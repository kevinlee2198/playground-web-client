import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({
  loadGroupDates: vi.fn(),
  loadGroupGames: vi.fn(),
  loadWeeklyGames: vi.fn(),
  readGroupDates: vi.fn(),
  readGroupGames: vi.fn(),
}));

vi.mock("@/features/group/reads/load-group-dates", () => reads);
vi.mock("@/features/group/reads/load-group-games", () => reads);
vi.mock("@/features/group/reads/load-weekly-games", () => reads);
vi.mock("@/features/group/weekly-game/weekly-game", () => ({
  WeeklyGame: ({ weeklyGame }: { weeklyGame: { name: string | null } }) => (
    <h3>{weeklyGame.name}</h3>
  ),
}));
vi.mock("@/features/group/reads/read-group-dates", () => reads);
vi.mock("@/features/group/reads/read-group-games", () => reads);
vi.mock("@/features/group/group-date", () => ({
  GroupDate: ({ game }: { game: { id: string } }) => <a href={`/game/${game.id}`}>{game.id}</a>,
}));
vi.mock("@/features/game/answers/card-answer", () => ({ CardAnswer: () => null }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: vi.fn(),
}));

import { NextPart } from "@/features/group/next-part";
import { ResultsPart } from "@/features/group/results-part";
import { GameStatus, GroupStatus } from "@/graphql/enums.generated";
import { mockGameCard, mockGameList } from "../../../tests/fixtures/mock-data/game-cards";
import { mockGroup, mockGroupDate, mockGroupDates } from "../../../tests/fixtures/mock-data/group-page";
import { mockWeeklyGame, mockWeeklyGames } from "../../../tests/fixtures/mock-data/weekly-games";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

let triggers: ReturnType<typeof stubIntersectionObserver>;

const loaded = <TData,>(data: TData) => ({ kind: "loaded", data });
const FAILED = { kind: "failed" };
const played = (id: string, gameStatus: GameStatus = GameStatus.COMPLETE) =>
  mockGameCard({ id, gameStatus, startDate: "2026-12-01T00:00:00Z" });

const links = () =>
  screen.queryAllByRole("link").map((link) => link.getAttribute("href"));

async function show(part: typeof NextPart, group: Parameters<typeof mockGroup>[0] = {}) {
  renderWithMessages(<>{await part({ group: mockGroup(group), headingId: "name" })}</>);
}

function answerResults(today: unknown, earlier: unknown) {
  reads.loadGroupGames.mockImplementation(async ({ filter }) =>
    filter.startAfter ? today : earlier,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  reads.loadWeeklyGames.mockResolvedValue(loaded(mockWeeklyGames()));
  triggers = stubIntersectionObserver();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("begins Next with the game that is being played, then the dates", async () => {
  reads.loadGroupGames.mockResolvedValue(
    loaded(mockGameList([played("now", GameStatus.IN_PROGRESS)])),
  );
  reads.loadGroupDates.mockResolvedValue(
    loaded(mockGroupDates([mockGroupDate({ id: "a" }), mockGroupDate({ id: "b" })])),
  );
  await show(NextPart);

  expect(links()).toEqual(["/game/now", "/game/a", "/game/b"]);
});

it("adds the next dates when the end comes into view, with the same question", async () => {
  reads.loadGroupGames.mockResolvedValue(loaded(mockGameList([])));
  reads.loadGroupDates.mockResolvedValue(
    loaded(mockGroupDates([mockGroupDate({ id: "a" })], "cursor-20")),
  );
  reads.readGroupDates.mockResolvedValue(loaded(mockGroupDates([mockGroupDate({ id: "b" })])));
  await show(NextPart);
  await triggers.intersect();

  await waitFor(() => expect(links()).toEqual(["/game/a", "/game/b"]));
  const [asked] = reads.loadGroupDates.mock.lastCall!;
  expect(reads.readGroupDates).toHaveBeenCalledExactlyOnceWith({ ...asked, after: "cursor-20" });
});

it.each([
  [
    "an organizer, who can make a weekly game or plan one game",
    true,
    ["/group/group-1/weekly-game", "/game?group=group-1"],
  ],
  ["a member", false, []],
])("says that nothing is planned to %s", async (_who, canUpdate, offered) => {
  reads.loadGroupGames.mockResolvedValue(loaded(mockGameList([])));
  reads.loadGroupDates.mockResolvedValue(loaded(mockGroupDates([])));
  await show(NextPart, { canUpdate });

  expect(screen.getByText("No games yet.")).toBeInTheDocument();
  expect(links()).toEqual(offered);
});

it("shows every weekly game the server gives under the dates, also while they have no game", async () => {
  reads.loadGroupGames.mockResolvedValue(loaded(mockGameList([])));
  reads.loadGroupDates.mockResolvedValue(loaded(mockGroupDates([])));
  reads.loadWeeklyGames.mockResolvedValue(
    loaded(
      mockWeeklyGames([
        mockWeeklyGame({ name: "Thursday run" }),
        mockWeeklyGame({ id: "series-2", name: "Sunday run", canAlwaysIn: false }),
      ]),
    ),
  );
  await show(NextPart);

  expect(screen.getByRole("heading", { name: "Thursday run" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Sunday run" })).toBeInTheDocument();
  expect(screen.queryByText("No games yet.")).not.toBeInTheDocument();
});

it("shows no weekly games in a closed group, and does not ask for them", async () => {
  reads.loadGroupGames.mockResolvedValue(loaded(mockGameList([])));
  reads.loadGroupDates.mockResolvedValue(loaded(mockGroupDates([])));
  reads.loadWeeklyGames.mockResolvedValue(loaded(mockWeeklyGames([mockWeeklyGame()])));
  await show(NextPart, { status: GroupStatus.ARCHIVED });

  expect(screen.getByText("No games yet.")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Thursday run" })).not.toBeInTheDocument();
  expect(reads.loadWeeklyGames).not.toHaveBeenCalled();
});

it.each([
  ["the dates", loaded(mockGameList([])), FAILED, loaded(mockWeeklyGames())],
  ["what is being played", FAILED, loaded(mockGroupDates([])), loaded(mockWeeklyGames())],
  ["the weekly games", loaded(mockGameList([])), loaded(mockGroupDates([])), FAILED],
])("offers another try when %s cannot be read", async (_what, underWay, dates, weeklyGames) => {
  reads.loadGroupGames.mockResolvedValue(underWay);
  reads.loadGroupDates.mockResolvedValue(dates);
  reads.loadWeeklyGames.mockResolvedValue(weeklyGames);
  await show(NextPart);

  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(screen.queryByText("No games yet.")).not.toBeInTheDocument();
});

it("begins Results with today's, then the earlier ones, under the way to add one", async () => {
  answerResults(
    loaded(mockGameList([played("today")])),
    loaded(mockGameList([played("last week")])),
  );
  await show(ResultsPart);

  expect(links()).toEqual(["/game/played?group=group-1", "/game/today", "/game/last week"]);
});

it("adds the next results, with the question of the earlier ones", async () => {
  const earlier = mockGameList([played("a")]);
  answerResults(
    loaded(mockGameList([])),
    loaded({ ...earlier, pageInfo: { hasNextPage: true, endCursor: "cursor-20" } }),
  );
  reads.readGroupGames.mockResolvedValue(loaded(mockGameList([played("b")])));
  await show(ResultsPart, { canAddGame: false });
  await triggers.intersect();

  await waitFor(() => expect(links()).toEqual(["/game/a", "/game/b"]));
  const [sent] = reads.readGroupGames.mock.lastCall!;
  expect(sent).toMatchObject({ after: "cursor-20", filter: { startBefore: expect.any(String) } });
});

it.each([
  ["with the way to add one", true, ["/game/played?group=group-1"]],
  ["without it where the server says no, as in a closed group", false, []],
])("says that there are no results yet, %s", async (_what, canAddGame, offered) => {
  answerResults(loaded(mockGameList([])), loaded(mockGameList([])));
  await show(ResultsPart, { canAddGame });

  expect(screen.getByText("No results yet")).toBeInTheDocument();
  expect(links()).toEqual(offered);
});

it("offers another try when the results cannot be read", async () => {
  answerResults(loaded(mockGameList([])), FAILED);
  await show(ResultsPart);

  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
});
