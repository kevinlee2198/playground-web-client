import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MADE_UP_TOKEN } from "../../../../tests/fixtures/mock-data/games";
import { answerableGame, hoursFromNow, viewer } from "../../../helpers/answerable-game";
import { renderWithMessages } from "../../../helpers/render-with-messages";

vi.mock("@/features/game/answers/answer-game", () => ({ answerGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { toast } from "@/components/ui/toast";
import { AnswerButtons } from "@/features/game/answers/answer-buttons";
import { answerGame } from "@/features/game/answers/answer-game";
import type { AnswerableGameFragment } from "@/features/game/answers/answerable-game.generated";
import { GameAnswer, GameInvitationStatus } from "@/graphql/enums.generated";

const onAnswered = vi.fn();

function renderButtons(game: AnswerableGameFragment) {
  return renderWithMessages(<AnswerButtons game={game} onAnswered={onAnswered} />);
}

function serverAnswers(game: AnswerableGameFragment) {
  vi.mocked(answerGame).mockResolvedValue({
    kind: "worked",
    data: { __typename: "AnswerGameResponse", game },
  });
}

function shownButtons() {
  return screen
    .getAllByRole("button")
    .map((button) => `${button.textContent}${button.ariaPressed === "true" ? " (marked)" : ""}`);
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.mocked(answerGame).mockReset();
  vi.mocked(toast.add).mockReset();
  onAnswered.mockReset();
});

describe("which buttons a person sees", () => {
  it.each([
    ["asked by an invitation", { viewerInvitation: { status: GameInvitationStatus.PENDING } }],
    ["asked as a member of the group", { group: { id: "g" } }],
    ["asked as a player of the team", { viewerAthlete: viewer(null) }],
  ])("%s: both", (_who, asked) => {
    renderButtons(answerableGame(asked));
    expect(shownButtons()).toEqual(["I'm in", "Can't make it"]);
  });

  it("not asked: I'm in alone, and both after pressing it", () => {
    const { rerender } = renderButtons(answerableGame());
    expect(shownButtons()).toEqual(["I'm in"]);

    rerender(
      <AnswerButtons
        game={answerableGame({ viewerAthlete: viewer(GameAnswer.IN), inCount: 1 })}
        onAnswered={onAnswered}
      />,
    );
    expect(shownButtons()).toEqual(["I'm in (marked)", "Can't make it"]);
  });

  it("somebody who can't come sees that marked, and may still say I'm in", () => {
    renderButtons(answerableGame({ viewerAthlete: viewer(GameAnswer.OUT) }));
    expect(shownButtons()).toEqual(["I'm in", "Can't make it (marked)"]);
  });
});

describe("answering", () => {
  it("sends the game's link too, and shows what the server answered, not what was asked", async () => {
    const waiting = answerableGame({ viewerAthlete: viewer(GameAnswer.WAITING, 1), revision: 2 });
    serverAnswers(waiting);
    renderButtons(answerableGame({ shareToken: MADE_UP_TOKEN }));

    press("I'm in");

    await waitFor(() => expect(onAnswered).toHaveBeenCalledExactlyOnceWith(waiting));
    expect(answerGame).toHaveBeenCalledExactlyOnceWith("alice", {
      gameId: "1",
      answer: GameAnswer.IN,
      token: MADE_UP_TOKEN,
    });
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("does not send the marked answer again", () => {
    renderButtons(answerableGame({ viewerAthlete: viewer(GameAnswer.IN) }));
    press("I'm in");
    expect(answerGame).not.toHaveBeenCalled();
  });

  it("keeps showing what is saved when the answer did not arrive", async () => {
    vi.mocked(answerGame).mockResolvedValue({ kind: "failed" });
    renderButtons(answerableGame({ viewerAthlete: viewer(GameAnswer.IN) }));

    press("Can't make it");

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(shownButtons()).toEqual(["I'm in (marked)", "Can't make it"]);
  });
});

describe("a game that is full", () => {
  const full = { places: 10, inCount: 10 };

  it("offers the waiting list to somebody who is not in", () => {
    renderButtons(answerableGame(full));
    expect(shownButtons()).toEqual(["Join the waiting list"]);
  });

  it("tells somebody who waits their place in line and what will happen", () => {
    renderButtons(
      answerableGame({
        ...full,
        waitingCount: 1,
        viewerAthlete: viewer(GameAnswer.WAITING, 1),
        startDate: "2099-01-01T00:00:00Z",
      }),
    );
    expect(shownButtons()).toEqual(["On the waiting list (marked)", "Can't make it"]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "You're 1st in line. If a place comes free before Tuesday, Dec 30, 7:00 PM, you're in. After that, the first to press gets it.",
    );
  });

  it("says on the last day that the first to press gets a place", () => {
    renderButtons(
      answerableGame({
        ...full,
        waitingCount: 2,
        viewerAthlete: viewer(GameAnswer.WAITING, 2),
        startDate: hoursFromNow(23),
      }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "You're 2nd in line. When a place comes free, the first to press gets it.",
    );
  });

  it("lets somebody who waits press I'm in once a place came free", async () => {
    const waiting = answerableGame({
      places: 10,
      inCount: 9,
      waitingCount: 1,
      viewerAthlete: viewer(GameAnswer.WAITING, 1),
      startDate: hoursFromNow(23),
    });
    serverAnswers(waiting);
    renderButtons(waiting);
    expect(screen.getByRole("status")).toHaveTextContent("A place came free.");

    press("I'm in");
    await waitFor(() => expect(answerGame).toHaveBeenCalledOnce());
  });
});

describe("giving up a place", () => {
  const wanted = answerableGame({
    places: 10,
    inCount: 10,
    waitingCount: 2,
    viewerAthlete: viewer(GameAnswer.IN),
  });

  it("asks first when people are waiting", async () => {
    serverAnswers(wanted);
    renderButtons(wanted);

    press("Can't make it");
    const question = screen.getByRole("alertdialog", { name: "Give up your place?" });
    expect(question).toHaveTextContent("2 people are waiting.");
    expect(answerGame).not.toHaveBeenCalled();

    fireEvent.click(within(question).getByRole("button", { name: "Can't make it" }));
    await waitFor(() =>
      expect(answerGame).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        answer: GameAnswer.OUT,
        token: null,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it.each([
    ["nobody waits", { ...wanted, answers: { count: { in: 10 }, waitingCount: 0 } }],
    ["the person only waits", { ...wanted, viewerAthlete: viewer(GameAnswer.WAITING, 1) }],
  ])("does not ask when %s", async (_when, game) => {
    serverAnswers(game);
    renderButtons(game);
    press("Can't make it");
    await waitFor(() => expect(answerGame).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});
