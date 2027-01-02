import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { loadSeasonGames as LoadSeasonGames } from "@/features/league/reads/load-season-games";
import { mockSeasonGame, mockSeasonGames } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { loadSeasonGames } = vi.hoisted(() => ({ loadSeasonGames: vi.fn<typeof LoadSeasonGames>() }));

vi.mock("@/features/league/reads/load-season-games", () => ({ loadSeasonGames }));
vi.mock("@/features/league/reads/read-season-games", () => ({ readSeasonGames: vi.fn() }));
vi.mock("next-intl/server", () => import("../../helpers/server-translations"));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { YourNextGames } from "@/features/league/your-next-games";

const REDS = { id: "9", division: null };
const FOXES = { id: "4", division: null };
type Read = Awaited<ReturnType<typeof LoadSeasonGames>>;
type Own = React.ComponentProps<typeof YourNextGames>["ownTeams"];

function answerTeams(games: Record<string, Parameters<typeof mockSeasonGame>[0] | null>) {
  loadSeasonGames.mockImplementation(async ({ filter }): Promise<Read> => {
    const game = games[filter.leagueTeamId!];
    return { kind: "loaded", data: mockSeasonGames(game ? [mockSeasonGame(game)] : []) };
  });
}

async function show(ownTeams: Awaited<Own>, divisionId?: string) {
  const shown = await YourNextGames({
    leagueId: "7",
    seasonId: "71",
    divisionId,
    headingId: "league-name",
    ownTeams: Promise.resolve(ownTeams),
  });
  return renderWithMessages(<>{shown}</>);
}

const loaded = (...data: (typeof REDS)[]) => ({ kind: "loaded", data }) as const;
const section = () => screen.getByRole("region", { name: "Your next game" });
const shownLinks = () =>
  within(section())
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: new Date("2027-01-05T12:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

it("asks the server for the first planned game of each own team, and shows the soonest first", async () => {
  answerTeams({
    9: { id: "reds", startDate: "2027-01-12T00:00:00Z" },
    4: { id: "foxes", startDate: "2027-01-06T00:00:00Z" },
  });
  await show(loaded(REDS, FOXES));

  expect(shownLinks()).toEqual(["/game/foxes", "/game/reds"]);
  expect(loadSeasonGames).toHaveBeenCalledTimes(2);
  expect(loadSeasonGames).toHaveBeenCalledWith({
    leagueId: "7",
    seasonId: "71",
    sort: "SCHEDULED_AT_ASC",
    first: 1,
    filter: { leagueTeamId: "9", startAfter: "2027-01-05T12:00:00Z", statuses: ["SCHEDULED"] },
  });
});

it("says on which day the game is", async () => {
  answerTeams({ 9: { startDate: "2027-01-06T00:20:00Z" } });
  await show(loaded(REDS));

  expect(screen.getByRole("link")).toHaveAccessibleName("Tue, Jan 5 · 7:20 PM Reds Blues");
});

it("shows a game between two own teams once", async () => {
  answerTeams({ 9: { id: "same" }, 4: { id: "same" } });
  await show(loaded(REDS, FOXES));

  expect(shownLinks()).toEqual(["/game/same"]);
});

it("keeps to the chosen division", async () => {
  answerTeams({ 9: {} });
  await show(loaded(REDS), "2");

  expect(loadSeasonGames.mock.lastCall![0].filter).toHaveProperty("divisionId", "2");
});

it.each([
  ["has no team", loaded()],
  ["has no game coming", loaded(REDS)],
])("shows nothing to somebody who %s", async (_what, ownTeams) => {
  answerTeams({});
  const { container } = await show(ownTeams);

  expect(container).toBeEmptyDOMElement();
});

it("says so when the own teams cannot be read", async () => {
  await show({ kind: "failed" });

  expect(within(section()).getByRole("alert")).toBeInTheDocument();
});

it("keeps the game that could be read beside one that could not", async () => {
  loadSeasonGames.mockImplementation(async ({ filter }) =>
    filter.leagueTeamId === "9"
      ? { kind: "failed" }
      : { kind: "loaded", data: mockSeasonGames([mockSeasonGame({ id: "foxes" })]) },
  );
  await show(loaded(REDS, FOXES));

  expect(shownLinks()).toEqual(["/game/foxes"]);
  expect(within(section()).getByRole("alert")).toBeInTheDocument();
});
