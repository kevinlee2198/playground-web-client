import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { writeText } = vi.hoisted(() => ({ writeText: vi.fn(async () => {}) }));

vi.mock("@/features/game/answers/answer-game", () => ({ answerGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));

import { answerGame } from "@/features/game/answers/answer-game";
import { GroupDate } from "@/features/group/group-date";
import { GameAnswer, GameStatus, SportType } from "@/graphql/enums.generated";
import { mockGroupDate } from "../../../tests/fixtures/mock-data/group-page";
import { answerableGame, hoursFromNow, viewer } from "../../helpers/answerable-game";
import { renderWithMessages } from "../../helpers/render-with-messages";

const AT_SEVEN = "Tuesday, Mar 4, 2031, 7:00 PM EST";
const onAnswered = vi.fn();

function show(
  date: Parameters<typeof mockGroupDate>[0] = {},
  sportOfGroup: SportType | null = SportType.BASKETBALL,
) {
  return renderWithMessages(
    <GroupDate game={mockGroupDate(date)} sportOfGroup={sportOfGroup} onAnswered={onAnswered} />,
  );
}

async function sharedText() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Share" })));
  return writeText.mock.lastCall;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

it("shows when and where it is, how many are in, and leads to who is in", () => {
  show({
    court: "Court 3",
    place: { name: "A park", address: null, coordinates: null, venue: null },
  });

  expect(screen.getByRole("heading")).toHaveTextContent(AT_SEVEN);
  expect(screen.getByText("A park · Court 3")).toBeInTheDocument();
  expect(screen.getByText("8 of 10 in · 5 not answered")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Who is in" })).toHaveAttribute("href", "/game/date-1");
  expect(screen.queryByText("Basketball")).not.toBeInTheDocument();
});

it.each([
  ["another sport than the group's", SportType.SOCCER],
  ["its sport when the group has none", null],
])("names %s", (_what, sportOfGroup) => {
  show({}, sportOfGroup);

  expect(screen.getByText("Basketball")).toBeInTheDocument();
});

it("counts an answer at once, also in the text to share", async () => {
  vi.mocked(answerGame).mockResolvedValue({
    kind: "worked",
    data: {
      __typename: "AnswerGameResponse",
      game: answerableGame({
        id: "date-1",
        revision: 2,
        startDate: "2031-03-05T00:00:00Z",
        group: { id: "group-1" },
        places: 10,
        inCount: 9,
        notAnswered: 4,
        viewerAthlete: viewer(GameAnswer.IN),
      }),
    },
  });
  show();
  fireEvent.click(screen.getByRole("button", { name: "I'm in" }));

  expect(await screen.findByText("9 of 10 in · 4 not answered")).toBeInTheDocument();
  expect(await sharedText()).toEqual([
    `${AT_SEVEN}. 9 of 10 in, 1 place left http://localhost:3000/en/game/date-1`,
  ]);
});

it("shows a newer count that is read after the person's own answer", async () => {
  vi.mocked(answerGame).mockResolvedValue({
    kind: "worked",
    data: {
      __typename: "AnswerGameResponse",
      game: mockGroupDate({ revision: 2, answers: { count: { in: 9, notAnswered: 4 }, waitingCount: 0 } }),
    },
  });
  const { rerender } = show();
  fireEvent.click(screen.getByRole("button", { name: "I'm in" }));
  await screen.findByText(/^9 of 10 in/);

  const newer = mockGroupDate({
    revision: 3,
    answers: { count: { in: 7, notAnswered: 4 }, waitingCount: 0 },
  });
  rerender(
    <GroupDate game={newer} sportOfGroup={SportType.BASKETBALL} onAnswered={onAnswered} />,
  );

  expect(screen.getByText("7 of 10 in · 4 not answered")).toBeInTheDocument();
});

it.each([
  ["with the places left", {}, "8 of 10 in, 2 places left"],
  ["without places when there is no limit", { places: null }, "8 in"],
  ["as full", { places: 8 }, "Full, 8 in"],
])("shares a date %s", async (_what, date, text) => {
  show(date);

  expect(await sharedText()).toEqual([
    `${AT_SEVEN}. ${text} http://localhost:3000/en/game/date-1`,
  ]);
});

it("offers the waiting list when the date is full", () => {
  show({ places: 8 });

  expect(screen.getByRole("button", { name: "Join the waiting list" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "I'm in" })).not.toBeInTheDocument();
});

it("keeps a cancelled date with the organizer's line, and nothing to answer or share", () => {
  show({ gameStatus: GameStatus.CANCELLED, cancelNote: "The gym is closed" });

  expect(screen.getByText("Cancelled")).toBeInTheDocument();
  expect(screen.getByText("The gym is closed")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByText(/ in\b.*not answered/)).not.toBeInTheDocument();
});

it("takes no answers once the start has passed", () => {
  show({ startDate: hoursFromNow(-1) });

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Who is in" })).toBeInTheDocument();
});
