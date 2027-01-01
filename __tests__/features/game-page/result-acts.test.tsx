import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";

vi.mock("@/features/game-page/actions", () => ({}));
vi.mock("@/features/game-page/delete-game-dialog", () => ({ DeleteGameDialog: () => null }));
vi.mock("@/features/game-page/invite-users-dialog", () => ({ InviteUsersDialog: () => null }));
vi.mock("@/features/game-page/manage-editors-dialog", () => ({ ManageEditorsDialog: () => null }));
vi.mock("@/features/report/report-dialog", () => ({ ReportDialog: () => null }));
vi.mock("@/features/game-page/score-actions", () => ({
  confirmGameResult: vi.fn(),
  disputeGameResult: vi.fn(),
  forfeitGame: vi.fn(),
  recordGameWithoutScore: vi.fn(),
  reopenGameResult: vi.fn(),
  reportGameResult: vi.fn(),
  saveGameScore: vi.fn(),
  withdrawGameResult: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { toast } from "@/components/ui/toast";
import * as actions from "@/features/game-page/score-actions";
import { GameDetailActions } from "@/features/game-page/game-detail-actions";
import { GameScoreBlock } from "@/features/game-page/game-score-block";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameKind, GameResultState, GameStatus } from "@/graphql/enums.generated";
import {
  belongsToGroup,
  type MockResult,
  mockResult,
  pointsScore,
  setsScore,
  tennisDoubles,
  tennisScore,
} from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { emulateReducedMotion } from "../../helpers/reduced-motion";
import { renderWithMessages, WithMessages } from "../../helpers/render-with-messages";
import { teamSides } from "../../helpers/team-sides";

type Game = Partial<GameDetailFragment>;
type Waiting = NonNullable<MockResult["waiting"]>;

const scored = teamSides(pointsScore(21), pointsScore(18));
const noScore = teamSides(null, null);

const waiting = (overrides: Partial<Waiting> = {}): Waiting => ({
  sentBy: { id: "10" },
  countsAt: null,
  isDisputed: false,
  ...overrides,
});

const notConfirmed = (sent: Waiting | null = null) =>
  mockResult({ state: GameResultState.NOT_CONFIRMED, waiting: sent });

const league: Game = { kind: GameKind.REGULAR, gameStatus: GameStatus.COMPLETE, sides: scored };
const sent: Game = { ...league, result: notConfirmed(waiting()) };
const confirmed: Game = { ...league, result: mockResult() };

const PLAYER: Game = { canReportResult: true };
const SENDER: Game = { ...PLAYER, canWithdrawResult: true };
const OTHER_PLAYER: Game = { ...PLAYER, canDisputeResult: true };
const OTHER_CAPTAIN: Game = { ...OTHER_PLAYER, canConfirmResult: true };
const ADMIN: Game = { canReportResult: true, canSettleResult: true, canReopenResult: true };

const totals = [
  { sideId: "10", total: 21 },
  { sideId: "11", total: 18 },
];

function block(game: Game) {
  return (
    <GameScoreBlock
      game={basketballGameDetail(game)}
      statusPill={<span id="game-status" tabIndex={-1} />}
    />
  );
}

const show = (game: Game) => renderWithMessages(block(game));
const buttons = () => screen.queryAllByRole("button").map(({ textContent }) => textContent);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const enter = (team: string, value: string) =>
  fireEvent.change(screen.getByLabelText(team), { target: { value } });
const entered = () =>
  screen.getAllByRole("spinbutton").map((input) => (input as HTMLInputElement).value);

beforeEach(() => {
  emulateReducedMotion(true);
  vi.mocked(toast.add).mockReset();
  for (const action of Object.values<unknown>(actions)) {
    (action as Mock).mockReset().mockResolvedValue({ kind: "worked", data: {} });
  }
});

describe("what a person may do with a result", () => {
  it.each<[string, Game, Game, string[]]>([
    ["the other captain, of a sent score", sent, OTHER_CAPTAIN, ["Confirm", "Not Right"]],
    ["a player of the other team", sent, OTHER_PLAYER, ["Not Right"]],
    ["whoever sent it", sent, SENDER, ["Change Score", "Take Back"]],
    ["another player of their team", sent, PLAYER, ["Change Score"]],
    [
      "an admin, of a sent score",
      sent,
      { ...ADMIN, canConfirmResult: true },
      ["Confirm", "Change Score", "Reopen"],
    ],
    [
      "an admin who plays for the other team",
      sent,
      { ...ADMIN, canConfirmResult: true, canDisputeResult: true },
      ["Confirm", "Change Score", "Reopen"],
    ],
    ["a stranger, of a sent score", sent, {}, []],
    ["a player, without a score", { ...league, sides: noScore, result: notConfirmed() }, PLAYER, ["Enter Score"]],
    [
      "a player, of a score typed during the game",
      { ...league, result: notConfirmed() },
      PLAYER,
      ["Enter Score"],
    ],
    ["an admin, of a confirmed score", confirmed, ADMIN, ["Change Score", "Reopen"]],
    ["a captain, of a confirmed score", confirmed, {}, []],
    [
      "an admin, of a forfeit",
      { ...league, sides: noScore, result: mockResult({ state: GameResultState.FORFEIT, isStated: true }) },
      { canReopenResult: true },
      ["Reopen"],
    ],
    [
      "whoever runs a game of no league that is over",
      { gameStatus: GameStatus.COMPLETE },
      { canEnterResult: true },
      ["Change Result"],
    ],
    [
      "whoever runs one that has no score",
      { gameStatus: GameStatus.COMPLETE, sides: noScore },
      { canEnterResult: true },
      ["Enter Result"],
    ],
    [
      "whoever runs one of which the winner was said",
      { gameStatus: GameStatus.COMPLETE, sides: noScore, result: mockResult({ isStated: true }) },
      { canEnterResult: true },
      ["Change Result"],
    ],
    [
      "whoever runs a game that should have started",
      { gameStatus: GameStatus.SCHEDULED, sides: noScore },
      { canEnterResult: true },
      ["Enter Result"],
    ],
    [
      "a player of a league game that should have started",
      { kind: GameKind.REGULAR, gameStatus: GameStatus.SCHEDULED, sides: noScore },
      PLAYER,
      ["Enter Result"],
    ],
    ["a scorekeeper of a live game", { kind: GameKind.REGULAR }, { canEnterResult: true }, ["Change Score"]],
    [
      "a player of a live league game",
      { kind: GameKind.REGULAR },
      PLAYER,
      ["Enter Score"],
    ],
  ])("%s", (_who, game, can, names) => {
    show({ ...game, ...can });

    expect(buttons()).toEqual(names);
  });

  it("offers no score in a closed group game, but its runner can open it again", () => {
    const page = (can: Game) => {
      const game = basketballGameDetail({
        ...belongsToGroup,
        gameStatus: GameStatus.COMPLETE,
        sides: scored,
        ...can,
      });
      return (
        <WithMessages>
          <GameScoreBlock game={game} statusPill={null} />
          <GameDetailActions isSignedIn game={game} />
        </WithMessages>
      );
    };
    const { rerender } = render(page({ canEnterResult: true, canFinalizeResults: true }));
    expect(buttons()).toContain("Change Result");

    rerender(page({ canEnterResult: false, canUnfinalizeResults: true }));
    expect(buttons()).not.toContain("Change Result");
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    expect(screen.getByRole("menuitem", { name: "Open for Players" })).toBeInTheDocument();
  });

  it("shows before the game only what may be done, not the teams or a score again", () => {
    const { container } = show({
      gameStatus: GameStatus.SCHEDULED,
      sides: noScore,
      canEnterResult: true,
    });

    expect(container).toHaveTextContent(/^Enter Result$/);
  });
});

describe("the winner's mark", () => {
  it.each<[string, Game, string[]]>([
    ["a league score that is typed but not sent", { ...league, result: notConfirmed() }, []],
    ["one that is sent", sent, []],
    [
      "one the teams disagree about",
      { ...league, result: notConfirmed(waiting({ isDisputed: true })) },
      [],
    ],
    ["a confirmed one", confirmed, ["Team Alpha"]],
    [
      "the score of a game in no league",
      { gameStatus: GameStatus.COMPLETE, sides: scored },
      ["Team Alpha"],
    ],
  ])("of %s", (_what, game, winners) => {
    show(game);

    expect(
      screen.queryAllByText("Winner").map((mark) => mark.closest("p")?.lastChild?.textContent),
    ).toEqual(winners);
  });

  it("is not a tie either while nobody has confirmed equal scores", () => {
    const sides = teamSides(pointsScore(21), pointsScore(21));
    const { rerender } = show({ ...sent, sides });
    expect(screen.queryByText("Tie")).toBeNull();

    rerender(block({ ...confirmed, sides }));
    expect(screen.getByText("Tie")).toBeInTheDocument();
  });
});

describe("what the teams read about a score that waits", () => {
  const friday = "2027-01-08T19:05:00Z";

  it.each<[string, Waiting | null, string | RegExp | null]>([
    ["only a captain can confirm", waiting(), "Sent by Team Alpha. Team Beta have to confirm it."],
    [
      "it counts after a time",
      waiting({ sentBy: { id: "11" }, countsAt: friday }),
      /^Sent by Team Beta\. Final Friday 7:05\sPM unless Team Alpha say it is not right\.$/,
    ],
    ["the teams disagree", waiting({ isDisputed: true, countsAt: friday }), "The teams disagree."],
    ["it waits and the person is a stranger", null, null],
  ])("when %s", (_when, sentScore, sentence) => {
    vi.stubEnv("TZ", "UTC");
    show({ ...league, result: notConfirmed(sentScore) });

    if (sentence) expect(screen.getByText(sentence)).toBeInTheDocument();
    else expect(screen.queryByText(/Sent by|disagree/)).toBeNull();
  });

  it("is not drawn around an empty time on the server", () => {
    const html = renderToString(
      <WithMessages>
        {block({ ...league, result: notConfirmed(waiting({ countsAt: friday })) })}
      </WithMessages>,
    );

    expect(html).not.toContain("Sent by");
  });
});

describe("the acts of a league result", () => {
  it("confirms with the totals on the screen", async () => {
    const { rerender } = show({ ...sent, ...OTHER_CAPTAIN });
    rerender(block({ ...sent, ...OTHER_CAPTAIN, sides: teamSides(pointsScore(21), pointsScore(19)) }));

    press("Confirm");

    await waitFor(() =>
      expect(actions.confirmGameResult).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        totals: [totals[0], { sideId: "11", total: 19 }],
      }),
    );
  });

  it("moves the focus to the status when the pressed button goes away", async () => {
    const { rerender } = show({ ...sent, ...OTHER_CAPTAIN });
    screen.getByRole("button", { name: "Confirm" }).focus();
    press("Confirm");
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled());

    rerender(block(confirmed));

    expect(document.getElementById("game-status")).toHaveFocus();
  });

  it("takes the score back", async () => {
    show({ ...sent, ...SENDER });

    press("Take Back");

    await waitFor(() =>
      expect(actions.withdrawGameResult).toHaveBeenCalledExactlyOnceWith("alice", "1"),
    );
  });

  it("disables every button while one of them is answered", async () => {
    const { promise, resolve } =
      Promise.withResolvers<Awaited<ReturnType<typeof actions.confirmGameResult>>>();
    vi.mocked(actions.confirmGameResult).mockReturnValue(promise);
    show({ ...sent, ...ADMIN, canConfirmResult: true });

    press("Confirm");

    await screen.findByRole("button", { name: "Confirming…" });
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAttribute("aria-disabled", "true");
    }
    await act(async () => resolve({ kind: "failed" }));
    expect(screen.getByRole("button", { name: "Confirm" })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it.each<[string, Game, string]>([
    ["waits", PLAYER, "Send Score"],
    ["counts at once", ADMIN, "Save Score"],
  ])("fills in the score that was typed, and says that it %s", async (_what, can, name) => {
    show({ ...league, result: notConfirmed(), ...can });
    press("Enter Score");
    expect(entered()).toEqual(["21", "18"]);

    press(name);

    await waitFor(() =>
      expect(actions.reportGameResult).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        totals,
      }),
    );
    expect(actions.saveGameScore).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
  });

  it("says that sending the score of a live game ends it", () => {
    show({ kind: GameKind.REGULAR, sides: scored, ...PLAYER });
    press("Enter Score");

    expect(screen.getByText("Sending the score ends the game.")).toBeInTheDocument();
  });

  it("asks for the sets each team won, at most 25", async () => {
    show({
      ...league,
      ...tennisDoubles,
      sides: teamSides(tennisScore(2, [6, 6]), tennisScore(0, [3, 4])),
      result: notConfirmed(),
      ...PLAYER,
    });
    press("Enter Score");
    expect(screen.getByText("Sets won")).toBeInTheDocument();
    expect(entered()).toEqual(["2", "0"]);
    enter("Team Alpha", "26");

    press("Send Score");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a whole number from 0 to 25.",
    );
    expect(actions.reportGameResult).not.toHaveBeenCalled();
  });

  it("reopens only with a reason", async () => {
    show({ ...confirmed, ...ADMIN });
    press("Reopen");
    const dialog = within(await screen.findByRole("alertdialog"));
    const reopen = () => fireEvent.click(dialog.getByRole("button", { name: "Reopen" }));
    expect(dialog.getByText(/Both teams may read why\.$/)).toBeInTheDocument();

    reopen();
    expect(await dialog.findByRole("alert")).toHaveTextContent("Required");
    expect(actions.reopenGameResult).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByRole("textbox"), { target: { value: " Wrong game " } });
    reopen();

    await waitFor(() =>
      expect(actions.reopenGameResult).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        reason: "Wrong game",
      }),
    );
  });

  it("closes the question about reopening when somebody else has reopened it", async () => {
    const { rerender } = show({ ...confirmed, ...ADMIN });
    press("Reopen");
    await screen.findByRole("alertdialog");

    await act(async () =>
      rerender(
        block({
          ...league,
          sides: noScore,
          result: notConfirmed(),
          ...ADMIN,
          canReopenResult: false,
        }),
      ),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

describe("Not Right", () => {
  const openObjection = () => {
    const view = show({ ...sent, ...OTHER_CAPTAIN });
    press("Not Right");
    return view;
  };

  it("opens an empty form that says nothing is sent yet, and sends nothing when it is left", () => {
    openObjection();

    expect(
      screen.getByText("Team Alpha sent 21–18. You have not sent anything yet."),
    ).toBeInTheDocument();
    expect(entered()).toEqual(["", ""]);

    press("Cancel");

    expect(screen.getByRole("button", { name: "Not Right" })).toBeInTheDocument();
    expect(actions.reportGameResult).not.toHaveBeenCalled();
    expect(actions.disputeGameResult).not.toHaveBeenCalled();
  });

  it("names the team that sent the score when it is the second one", () => {
    show({ ...sent, result: notConfirmed(waiting({ sentBy: { id: "11" } })), ...OTHER_CAPTAIN });
    press("Not Right");

    expect(
      screen.getByText("Team Beta sent 21–18. You have not sent anything yet."),
    ).toBeInTheDocument();
  });

  it("sends another score", async () => {
    openObjection();
    enter("Team Alpha", "20");
    enter("Team Beta", "22");

    press("Send Score");

    await waitFor(() =>
      expect(actions.reportGameResult).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        totals: [
          { sideId: "10", total: 20 },
          { sideId: "11", total: 22 },
        ],
      }),
    );
  });

  it("shows a score that changes meanwhile, and keeps what was typed", () => {
    const { rerender } = openObjection();
    enter("Team Alpha", "20");

    rerender(
      block({ ...sent, ...OTHER_CAPTAIN, sides: teamSides(pointsScore(22), pointsScore(18)) }),
    );

    expect(
      screen.getByText("Team Alpha sent 22–18. You have not sent anything yet."),
    ).toBeInTheDocument();
    expect(entered()).toEqual(["20", ""]);
  });

  it("becomes an ordinary score when the other team took theirs back", () => {
    const { rerender } = openObjection();

    rerender(block({ ...league, sides: noScore, result: notConfirmed(), ...PLAYER }));

    expect(screen.queryByText(/You have not sent anything yet/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Just Say It's Wrong" })).toBeNull();
    expect(screen.getByRole("button", { name: "Send Score" })).toBeInTheDocument();
  });

  it.each([
    ["with a line", " We had 22 ", "We had 22"],
    ["without one", "", undefined],
  ])("just says that it is wrong, %s", async (_what, typed, note) => {
    openObjection();
    press("Just Say It's Wrong");
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(actions.disputeGameResult).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: typed } });

    fireEvent.click(dialog.getByRole("button", { name: "Just Say It's Wrong" }));

    await waitFor(() =>
      expect(actions.disputeGameResult).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        note,
      }),
    );
    expect(actions.reportGameResult).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
  });
});

describe("Nobody Counted", () => {
  const friendly: Game = {
    gameStatus: GameStatus.COMPLETE,
    sides: noScore,
    canEnterResult: true,
    canRecordWithoutScore: true,
  };

  it.each([
    ["Team Alpha", "10"],
    ["Team Beta", "11"],
    ["We Just Played", null],
  ])("says who won with one press on %s", async (name, winnerSideId) => {
    show(friendly);
    press("Enter Result");
    press("Nobody Counted");
    const dialog = within(await screen.findByRole("alertdialog", { name: "Who won?" }));

    fireEvent.click(dialog.getByRole("button", { name }));

    await waitFor(() =>
      expect(actions.recordGameWithoutScore).toHaveBeenCalledExactlyOnceWith("alice", {
        gameId: "1",
        winnerSideId,
      }),
    );
    expect(actions.saveGameScore).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
  });

  const shownLater = ["Saved. It shows once the game is over."];
  const nothingKept = ["OK. No score and no winner."];

  it.each<[string, Game, string, string[]]>([
    ["of a live game", { gameStatus: GameStatus.IN_PROGRESS }, "Team Alpha", shownLater],
    ["of a live game", { gameStatus: GameStatus.IN_PROGRESS }, "We Just Played", nothingKept],
    ["of a game that is over", {}, "Team Alpha", []],
    ["of a game that is over", {}, "We Just Played", nothingKept],
    [
      "of a game whose winner goes away",
      { result: mockResult({ isStated: true }), winnerSide: { id: "10" } },
      "We Just Played",
      [],
    ],
    ["of a game whose score goes away", { sides: scored }, "We Just Played", []],
    [
      "of a game that is over with it",
      { gameStatus: GameStatus.SCHEDULED },
      "We Just Played",
      [],
    ],
  ])("says that it worked only when the page does not show it: %s", async (_what, game, name, said) => {
    show({ ...friendly, ...game });
    fireEvent.click(screen.getByRole("button", { name: /^(Enter|Change) (Score|Result)$/ }));
    press("Nobody Counted");
    const dialog = within(await screen.findByRole("alertdialog"));

    fireEvent.click(dialog.getByRole("button", { name }));

    await waitFor(() => expect(screen.queryByRole("spinbutton")).toBeNull());
    expect(vi.mocked(toast.add).mock.calls.map(([{ title }]) => title)).toEqual(said);
  });

  it("is not offered where the server does not allow it", () => {
    show({ ...friendly, canRecordWithoutScore: false });
    press("Enter Result");

    expect(screen.queryByRole("button", { name: "Nobody Counted" })).toBeNull();
  });

  it("closes its question when it may no longer be answered", async () => {
    const { rerender } = show(friendly);
    press("Enter Result");
    press("Nobody Counted");
    await screen.findByRole("alertdialog");

    await act(async () => rerender(block({ ...friendly, canRecordWithoutScore: false })));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

it("starts the form again when sets can no longer be entered, only how many were won", () => {
  const sets: Game = {
    ...tennisDoubles,
    sportType: "VOLLEYBALL",
    metadata: { __typename: "VolleyballGameMetadata" } as GameDetailFragment["metadata"],
    kind: GameKind.REGULAR,
    sides: teamSides(setsScore(1, [25]), setsScore(0, [20])),
  };
  const { rerender } = show({ ...sets, canEnterResult: true });
  press("Change Score");
  expect(entered()).toEqual(["25", "20"]);

  rerender(
    block({ ...sets, gameStatus: GameStatus.COMPLETE, result: notConfirmed(), ...PLAYER }),
  );

  expect(entered()).toEqual(["1", "0"]);
});
