import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/group/weekly-game/actions", () => ({ setAlwaysIn: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { setAlwaysIn } from "@/features/group/weekly-game/actions";
import { WeeklyGame } from "@/features/group/weekly-game/weekly-game";
import { GameAnswer, GameStatus } from "@/graphql/enums.generated";
import { mockMember } from "../../../../tests/fixtures/mock-data/members";
import { mockComingGame, mockWeeklyGame } from "../../../../tests/fixtures/mock-data/weekly-games";
import { answerableGame, viewer } from "../../../helpers/answerable-game";
import { renderWithMessages } from "../../../helpers/render-with-messages";

type Overrides = Parameters<typeof mockWeeklyGame>[0];
type Answered = React.ComponentProps<typeof WeeklyGame>["answered"];

const shown = (overrides: Overrides, answered: Answered = {}) => (
  <WeeklyGame
    groupId="group-1"
    weeklyGame={mockWeeklyGame(overrides)}
    answered={answered}
    today="2031-01-07"
  />
);
const show = (overrides: Overrides = {}) => renderWithMessages(shown(overrides));
const alwaysIn = () => screen.getByRole("switch", { name: "Always in" });
const withRegulars = {
  canUpdate: true,
  regulars: [mockMember({ name: "Ada" }), mockMember({ name: "Ben" })],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(setAlwaysIn).mockResolvedValue({
    kind: "worked",
    data: { __typename: "SetAlwaysInResponse" },
  });
});

it.each<[string, Overrides, string]>([
  ["what follows the games that are there", {}, "Then every Thursday."],
  ["several days", { days: ["TUESDAY", "THURSDAY"] }, "Then every Tuesday and Thursday."],
  ["every second week", { everyWeeks: 2 }, "Then every second week on Thursday."],
  [
    "the first day while there is no game",
    { comingGames: [], firstDay: "2031-03-06" },
    "Every Thursday from March 6, 2031.",
  ],
  [
    "no first day that has passed while there is no game",
    { comingGames: [], firstDay: "2031-01-02" },
    "Every Thursday.",
  ],
  ["the last day", { lastDay: "2031-05-29" }, "Every Thursday until May 29, 2031."],
])("says %s", (_what, overrides, sentence) => {
  show(overrides);

  expect(screen.getByText(`${sentence} Answers open two weeks before.`)).toBeInTheDocument();
});

it.each([
  ["its name", "Thursday run", "Thursday run"],
  ["its sport without one", null, "Basketball"],
])("is called by %s", (_what, name, heading) => {
  show({ name });

  expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
});

it("says what Always in does, and turns it on", async () => {
  show();
  expect(alwaysIn()).not.toBeChecked();
  expect(alwaysIn()).toHaveAccessibleDescription(
    "Puts you in the coming games you haven't answered, and in each new one.",
  );

  fireEvent.click(alwaysIn());

  await waitFor(() =>
    expect(setAlwaysIn).toHaveBeenCalledExactlyOnceWith("alice", {
      seriesId: "series-1",
      alwaysIn: true,
    }),
  );
});

it("names the games a regular is in and waits for, and none that is off or answered otherwise", () => {
  show({
    viewerAlwaysIn: true,
    comingGames: [
      mockComingGame("a", "2031-01-02", GameAnswer.IN),
      mockComingGame("b", "2031-01-09", GameAnswer.OUT),
      mockComingGame("c", "2031-01-16", GameAnswer.IN, { gameStatus: GameStatus.CANCELLED }),
      mockComingGame("d", "2031-01-23", GameAnswer.IN),
      mockComingGame("e", "2031-01-30", GameAnswer.WAITING),
    ],
  });

  expect(alwaysIn()).toBeChecked();
  expect(screen.getByRole("status")).toHaveTextContent(
    "You're in on January 2 and January 23. You're waiting on January 30.",
  );
});

it("names the games somebody is still in after turning it off, as they answer them", async () => {
  const comingGames = [
    mockComingGame("a", "2031-01-02", GameAnswer.IN),
    mockComingGame("b", "2031-01-09", GameAnswer.IN),
  ];
  const { rerender } = show({ viewerAlwaysIn: true, comingGames });
  fireEvent.click(alwaysIn());
  await waitFor(() => expect(setAlwaysIn).toHaveBeenCalledOnce());
  rerender(shown({ comingGames }));

  expect(await screen.findByText("You're still in on January 2 and January 9.")).toBeInTheDocument();

  rerender(
    shown(
      { comingGames },
      { a: answerableGame({ id: "a", revision: 2, viewerAthlete: viewer(GameAnswer.OUT) }) },
    ),
  );
  expect(screen.getByText("You're still in on January 9.")).toBeInTheDocument();
});

it("says nothing about games to somebody who never turned it on", () => {
  show({ comingGames: [mockComingGame("a", "2031-01-02", GameAnswer.IN)] });

  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("stays as it was when turning it on fails", async () => {
  vi.mocked(setAlwaysIn).mockResolvedValue({ kind: "failed" });
  show();
  fireEvent.click(alwaysIn());

  await waitFor(() => expect(setAlwaysIn).toHaveBeenCalledOnce());
  await waitFor(() => expect(alwaysIn()).not.toBeChecked());
});

it("shows an organizer who is always in, and ends it for one of them after a question", async () => {
  show(withRegulars);
  const list = screen.getByRole("list", { name: "Who is always in" });
  const ben = within(list).getAllByRole("listitem")[1];
  fireEvent.click(within(ben).getByRole("button", { name: "Remove Ben" }));
  const question = await screen.findByRole("alertdialog", { name: "End always in for Ben?" });
  expect(setAlwaysIn).not.toHaveBeenCalled();
  fireEvent.click(within(question).getByRole("button", { name: "Remove" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(setAlwaysIn).toHaveBeenCalledExactlyOnceWith("alice", {
    seriesId: "series-1",
    alwaysIn: false,
    memberId: "member-ben",
  });
});

it("keeps the keyboard's place when nobody is always in any more", async () => {
  const onlyBen = { canUpdate: true, regulars: [mockMember({ name: "Ben" })] };
  const { rerender } = show(onlyBen);
  vi.mocked(setAlwaysIn).mockImplementation(async () => {
    rerender(shown({ canUpdate: true }));
    return { kind: "worked", data: { __typename: "SetAlwaysInResponse" } };
  });
  fireEvent.click(screen.getByRole("button", { name: "Remove Ben" }));
  const question = await screen.findByRole("alertdialog");
  fireEvent.click(within(question).getByRole("button", { name: "Remove" }));

  await waitFor(() => expect(screen.queryByText("Who is always in")).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole("heading", { name: "Thursday run" })).toHaveFocus());
});

it("leads an organizer to the weekly game's own page", () => {
  show({ canUpdate: true });

  expect(screen.getByRole("link", { name: "Edit Thursday run" })).toHaveAttribute(
    "href",
    "/group/group-1/weekly-game/series-1",
  );
});

it("shows a member none of that", () => {
  show({ ...withRegulars, canUpdate: false });

  expect(screen.queryByText("Who is always in")).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

it("offers Always in only to who may say it", () => {
  show({ canAlwaysIn: false });

  expect(screen.queryByRole("switch")).not.toBeInTheDocument();
});
