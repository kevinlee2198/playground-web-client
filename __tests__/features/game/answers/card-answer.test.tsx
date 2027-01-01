import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { answerableGame, hoursFromNow, invitedBy, viewer } from "../../../helpers/answerable-game";
import { renderWithMessages } from "../../../helpers/render-with-messages";

vi.mock("@/features/game/answers/answer-game", () => ({ answerGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

import { answerGame } from "@/features/game/answers/answer-game";
import { CardAnswer } from "@/features/game/answers/card-answer";
import { GameAnswer, GameKind, GameStatus } from "@/graphql/enums.generated";

const asked = answerableGame({ group: { id: "g" }, places: 10, inCount: 6 });

it("asks somebody who is asked, and shows the server's answer until a newer game arrives", async () => {
  vi.mocked(answerGame).mockResolvedValue({
    kind: "worked",
    data: {
      __typename: "AnswerGameResponse",
      game: {
        ...asked,
        answers: { count: { in: 7, notAnswered: null },waitingCount: 0 },
        revision: 5,
        viewerAthlete: viewer(GameAnswer.IN),
      },
    },
  });
  const { rerender } = renderWithMessages(<CardAnswer game={asked} />);
  expect(screen.getByText("Are you in?")).toBeInTheDocument();
  expect(screen.getByText("6 of 10 in")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "I'm in" }));

  expect(await screen.findByText("7 of 10 in")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "I'm in" })).toHaveAttribute("aria-pressed", "true");

  rerender(<CardAnswer game={{ ...answerableGame({ inCount: 3, places: 10 }), revision: 6 }} />);
  expect(screen.getByText("3 of 10 in")).toBeInTheDocument();
});

describe("in a league game", () => {
  const blues = { name: "Blues", athletes: [{ id: "other" }], cannot: null, answers: { in: 5 } };
  const reds = (inCount: number, isComing = true) => ({
    name: "Reds",
    athletes: isComing ? [{ id: "my-place" }] : [],
    cannot: isComing ? [] : [{ id: "my-place" }],
    answers: { in: inCount },
  });
  const game = answerableGame({
    kind: GameKind.REGULAR,
    viewerAthlete: viewer(null),
    inCount: 12,
    sides: [blues, reds(7)],
  });

  it("tells a player that their team counts on them, and how many of that team are in", () => {
    renderWithMessages(<CardAnswer game={game} />);
    expect(screen.getByText("Your team counts on you. Are you in?")).toBeInTheDocument();
    expect(screen.getByText("Reds: 7 in")).toBeInTheDocument();
  });

  it("still counts that team for a player who can't make it, and tells the page", async () => {
    const answered = {
      ...game,
      revision: 2,
      viewerAthlete: viewer(GameAnswer.OUT),
      sides: [blues, reds(6, false)],
    };
    vi.mocked(answerGame).mockResolvedValue({
      kind: "worked",
      data: { __typename: "AnswerGameResponse", game: answered },
    });
    const onAnswered = vi.fn();
    renderWithMessages(<CardAnswer game={game} onAnswered={onAnswered} />);

    fireEvent.click(screen.getByRole("button", { name: "Can't make it" }));

    expect(await screen.findByText("Reds: 6 in")).toBeInTheDocument();
    expect(onAnswered).toHaveBeenCalledWith(answered);
  });

  it("counts both teams for somebody who plays for neither", () => {
    renderWithMessages(<CardAnswer game={{ ...game, viewerAthlete: null }} />);
    expect(screen.getByText("12 in")).toBeInTheDocument();
  });
});

it.each([
  ["who asked somebody who was invited", invitedBy("Ben"), "Ben asks: are you in?"],
  ["nobody's name when the inviter is not shown", invitedBy(null), "Are you in?"],
  ["nobody's name once they answered", invitedBy("Ben", GameAnswer.OUT), "Are you in?"],
  ["nobody's name when nobody invited them", viewer(null), "Are you in?"],
])("says %s", (_what, viewerAthlete, question) => {
  renderWithMessages(<CardAnswer game={answerableGame({ viewerAthlete })} />);
  expect(screen.getByText(question)).toBeInTheDocument();
});

it("shows somebody who is not asked only how many are in", () => {
  renderWithMessages(<CardAnswer game={answerableGame({ inCount: 6 })} />);
  expect(screen.getByText("6 in")).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});

it("stops asking within a minute after the start has passed", () => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
  const { container } = renderWithMessages(
    <CardAnswer game={{ ...asked, startDate: hoursFromNow(1) }} />,
  );

  act(() => vi.advanceTimersByTime(59 * 60_000));
  expect(screen.getByText("Are you in?")).toBeInTheDocument();

  act(() => vi.advanceTimersByTime(2 * 60_000));
  expect(container).toBeEmptyDOMElement();
});

it.each([
  ["nobody is in and nobody is asked", answerableGame()],
  ["its start has passed", { ...asked, startDate: hoursFromNow(-1) }],
  ["somebody started it early", { ...asked, gameStatus: GameStatus.IN_PROGRESS }],
  ["it is cancelled", { ...asked, gameStatus: GameStatus.CANCELLED }],
])("shows nothing when %s", (_when, game) => {
  const { container } = renderWithMessages(<CardAnswer game={game} />);
  expect(container).toBeEmptyDOMElement();
});
