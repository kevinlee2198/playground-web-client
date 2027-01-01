import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      "game.actions.start": "Start Game",
      "game.actions.starting": "Starting…",
      "game.actions.end": "End Game",
      "game.actions.ending": "Ending…",
      "game.actions.edit": "Edit",
      "game.actions.delete": "Delete",
      "game.actions.cancel": "Cancel the game",
      "game.actions.resume": "It's on after all",
      "common.actions.moreOptions": "More options",
      "common.actions.cancel": "Cancel",
      "game.endConfirmation.title": "End this game?",
      "game.editors.title": "Manage Editors",
      "game.answers.stillRunsGame": "You still run this game",
      "game.actions.finalizeResults": "Close for Players",
      "game.actions.unfinalizeResults": "Open for Players",
      "game.result.forfeit": "Forfeit",
      "game.result.forfeitQuestion.title": "Which team did not play?",
      "invitations.inviteUsers": "Invite Users",
      "report.report": "Report",
      refused: "That's no longer possible.",
    };
    return map[key] ?? key;
  },
  useLocale: () => "en",
  useNow: () => new Date(),
}));

vi.mock("@/features/game-page/actions", () => ({
  startGame: vi.fn(),
  endGame: vi.fn(),
  resumeGame: vi.fn(),
  finalizeGameResults: vi.fn(),
  unfinalizeGameResults: vi.fn(),
  updateGame: vi.fn(),
}));

vi.mock("@/features/game-page/score-actions", () => ({ forfeitGame: vi.fn() }));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

vi.mock("@/features/game-page/delete-game-dialog", () => ({
  DeleteGameDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="delete-dialog">Delete Dialog</div> : null,
}));

vi.mock("@/features/game-page/cancel-game-dialog", () => ({
  CancelGameDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="cancel-dialog">Cancel Dialog</div> : null,
}));

vi.mock("@/features/report/report-dialog", () => ({
  ReportDialog: ({ open, reported }: { open: boolean; reported: Reported }) =>
    open ? <div data-testid="report-dialog">{JSON.stringify(reported)}</div> : null,
}));

vi.mock("@/features/game-page/manage-editors-dialog", () => ({
  ManageEditorsDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="editors-dialog">Editors Dialog</div> : null,
}));

vi.mock("@/features/game-page/invite-users-dialog", () => ({
  InviteUsersDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="invite-dialog">Invite Dialog</div> : null,
}));

vi.mock("@/features/game-page/form/update-game-form", () => ({
  UpdateGameForm: ({
    isStartFixed,
    canSetVisibility,
    currentLocalStart,
    inCount,
    change: [, send],
  }: Pick<
    Parameters<typeof UpdateGameForm>[0],
    "isStartFixed" | "canSetVisibility" | "currentLocalStart" | "inCount" | "change"
  >) => (
    <div data-testid="update-form">
      {isStartFixed ? "Start fixed" : "Start editable"} {currentLocalStart}{" "}
      {canSetVisibility ? "Audience chosen here" : "Audience fixed"} {inCount} in
      <button
        type="button"
        onClick={() => send((owner) => updateGame(owner, { id: "1" }), { input: vi.fn() })}
      >
        Save
      </button>
    </div>
  ),
}));

import {
  endGame,
  finalizeGameResults,
  resumeGame,
  startGame,
  unfinalizeGameResults,
  updateGame,
} from "@/features/game-page/actions";
import { GameDetailActions } from "@/features/game-page/game-detail-actions";
import type { UpdateGameForm } from "@/features/game-page/form/update-game-form";
import type { Reported } from "@/features/report/report-form";
import { toast } from "@/components/ui/toast";
import {
  GameAnswer,
  GameStatus,
  GameVisibility,
  SportType,
  ParticipationType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { MADE_UP_TOKEN, nothingAllowed } from "../../../tests/fixtures/mock-data/games";
import { hoursFromNow, viewer } from "../../helpers/answerable-game";
import { plannedGameFields } from "../../helpers/planned-game-fields";
import { teamSides } from "../../helpers/team-sides";

function makeGame(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    description: null,
    startDate: "2026-03-10T19:00:00Z",
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: 4,
    },
    gameStatus: GameStatus.SCHEDULED,
    ...nothingAllowed,
    visibility: GameVisibility.PUBLIC,
    statEntryMode: StatEntryMode.OPEN,
    place: null,
    court: null,
    participationType: ParticipationType.TEAM,
    sides: [],
    ...plannedGameFields,
    ...overrides,
  };
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: /More options/i }));
}

describe("GameDetailActions", () => {
  it("shows a visitor Share and no menu", () => {
    render(<GameDetailActions isSignedIn={false} game={makeGame()} />);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "common.actions.share",
    ]);
  });

  it("shows somebody signed in Share beside the menu", () => {
    render(<GameDetailActions isSignedIn game={makeGame()} />);
    expect(screen.getByRole("button", { name: "common.actions.share" })).toBeInTheDocument();
  });

  it("shows a visitor nothing of a game that the link opens for nobody new", () => {
    const game = makeGame({ visibility: GameVisibility.PRIVATE });
    const { container } = render(<GameDetailActions isSignedIn={false} game={game} />);
    expect(container.firstChild).toBeNull();
  });

  it("lets everybody signed in report the game", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ shareToken: MADE_UP_TOKEN })} />);
    openMenu();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Report"]);

    fireEvent.click(screen.getByRole("menuitem", { name: "Report" }));

    expect(screen.getByTestId("report-dialog")).toHaveTextContent(
      JSON.stringify({ thing: "game", subject: { gameId: "1" }, shareToken: MADE_UP_TOKEN }),
    );
  });

  it("keeps an open dialog mounted when the flags flip to all false", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(screen.getByTestId("update-form")).toBeInTheDocument();
    rerender(<GameDetailActions isSignedIn game={makeGame()} />);
    expect(screen.getByTestId("update-form")).toBeInTheDocument();
  });

  it("keeps the edit dialog open while it is saving, and closes it on Escape after a failure", async () => {
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof updateGame>>>();
    vi.mocked(updateGame).mockReturnValue(answer.promise);
    render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const isOpenWhileSaving = screen.queryByTestId("update-form") !== null;
    await act(async () => answer.resolve({ kind: "failed" }));
    expect(isOpenWhileSaving).toBe(true);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("update-form")).not.toBeInTheDocument());
  });

  it("renders End button only when canEnd", () => {
    render(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.IN_PROGRESS,
          canEnd: true,
        })}
      />,
    );
    expect(screen.getByRole("button", { name: /End Game/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Start Game/i })).not.toBeInTheDocument();
  });

  it("swaps Start for End when flags change", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canStart: true })} />);
    expect(screen.getByRole("button", { name: /Start Game/i })).toBeInTheDocument();
    rerender(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.IN_PROGRESS,
          canEnd: true,
        })}
      />,
    );
    expect(screen.queryByRole("button", { name: /Start Game/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /End Game/i })).toBeInTheDocument();
  });

  it("shows Edit only when canUpdate", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true })} />);
    openMenu();
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Manage Editors/i })).not.toBeInTheDocument();
  });

  it("shows Invite only when canInvite", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true })} />);
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /Invite Users/i })).not.toBeInTheDocument();
    rerender(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true, canInvite: true })} />);
    expect(screen.getByRole("menuitem", { name: /Invite Users/i })).toBeInTheDocument();
  });

  it("closes the invite dialog when the person may no longer invite", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canInvite: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Invite Users" }));
    expect(screen.getByTestId("invite-dialog")).toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame()} />);
    expect(screen.queryByTestId("invite-dialog")).not.toBeInTheDocument();
  });

  it("asks which team did not play only while the person may say so", async () => {
    const sides = teamSides(null, null);
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ sides })} />);
    openMenu();
    expect(screen.queryByRole("menuitem", { name: "Forfeit" })).not.toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame({ sides, canForfeit: true })} />);
    fireEvent.click(screen.getByRole("menuitem", { name: "Forfeit" }));
    expect(
      await screen.findByRole("alertdialog", { name: "Which team did not play?" }),
    ).toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame({ sides })} />);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("shows Close for Players only when canFinalizeResults", () => {
    const { rerender } = render(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          canUpdate: true,
        })}
      />,
    );
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /Close for Players/i })).not.toBeInTheDocument();
    rerender(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          canFinalizeResults: true,
        })}
      />,
    );
    expect(screen.getByRole("menuitem", { name: /Close for Players/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Open for Players/i })).not.toBeInTheDocument();
  });

  it("shows Open for Players only when canUnfinalizeResults", () => {
    const { rerender } = render(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          canUpdate: true,
        })}
      />,
    );
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /Open for Players/i })).not.toBeInTheDocument();
    rerender(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          canUnfinalizeResults: true,
        })}
      />,
    );
    expect(screen.getByRole("menuitem", { name: /Open for Players/i })).toBeInTheDocument();
  });

  it("shows Manage Editors and Delete only from their flags", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canManageEditors: true })} />);
    openMenu();
    expect(screen.getByRole("menuitem", { name: /Manage Editors/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Delete/i })).not.toBeInTheDocument();
    rerender(<GameDetailActions isSignedIn game={makeGame({ canManageEditors: true, canDelete: true })} />);
    expect(screen.getByRole("menuitem", { name: /Delete/i })).toBeInTheDocument();
  });

  it("shows only server-granted controls on a cancelled game", () => {
    render(
      <GameDetailActions
        isSignedIn
        game={makeGame({
          gameStatus: GameStatus.CANCELLED,
          canManageEditors: true,
        })}
      />,
    );
    expect(screen.queryByRole("button", { name: /Start Game/i })).not.toBeInTheDocument();
    openMenu();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Manage Editors",
      "Report",
    ]);
  });

  it("renders a separator before Delete", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true, canDelete: true })} />);
    openMenu();
    expect(screen.getByRole("separator")).toBeInTheDocument();
  });

  it("all action buttons have min-h-11 class for 44px touch targets", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ canStart: true, canUpdate: true })} />);
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveClass("min-h-11");
    }
  });

  it("opens delete dialog when Delete is clicked", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ canDelete: true })} />);
    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete/i }));
    expect(screen.getByTestId("delete-dialog")).toBeInTheDocument();
  });

  it("opens editors dialog when Manage Editors is clicked", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ canManageEditors: true })} />);
    expect(screen.queryByTestId("editors-dialog")).not.toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Manage Editors/i }));
    expect(screen.getByTestId("editors-dialog")).toBeInTheDocument();
  });

  it("opens update dialog with form when Edit is clicked", () => {
    render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true })} />);
    expect(screen.queryByTestId("update-form")).not.toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(screen.getByTestId("update-form")).toBeInTheDocument();
  });

  it.each([
    ["editable for a planned game", {}, "Start editable"],
    [
      "fixed for a game recorded after it was played",
      { recording: { recordedBy: null } },
      "Start fixed",
    ],
    [
      "fixed for a started game, which shows its real start",
      { gameStatus: GameStatus.IN_PROGRESS, startedAt: "2026-03-10T19:40:00Z" },
      "Start fixed",
    ],
  ])("keeps the start date %s", (_what, game, shown) => {
    render(<GameDetailActions isSignedIn game={makeGame({ ...game, canUpdate: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

    expect(screen.getByTestId("update-form")).toHaveTextContent(shown);
  });

  it.each([
    ["chosen here", true, "Audience chosen here"],
    ["fixed", false, "Audience fixed"],
  ])("who can see the game is %s when canSetVisibility is %s", (_what, canSetVisibility, shown) => {
    render(<GameDetailActions isSignedIn game={makeGame({ canSetVisibility, canUpdate: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

    expect(screen.getByTestId("update-form")).toHaveTextContent(shown);
  });

  it("opens the form with the clock time at the place", () => {
    render(
      <GameDetailActions isSignedIn game={makeGame({ localStart: "2026-07-04T19:00", canUpdate: true })} />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

    expect(screen.getByTestId("update-form")).toHaveTextContent("2026-07-04T19:00");
  });

  it("tells the form how many are in", () => {
    const answers = { ...makeGame().answers, count: { in: 8, notAnswered: null, cannot: null } };
    render(<GameDetailActions isSignedIn game={makeGame({ answers, canUpdate: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

    expect(screen.getByTestId("update-form")).toHaveTextContent("8 in");
  });

  it("offers to cancel the game only when canCancel, and closes the question when it is no longer so", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canUpdate: true })} />);
    openMenu();
    expect(screen.queryByRole("menuitem", { name: "Cancel the game" })).not.toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame({ canCancel: true })} />);
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel the game" }));
    expect(screen.getByTestId("cancel-dialog")).toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame()} />);
    expect(screen.queryByTestId("cancel-dialog")).not.toBeInTheDocument();
  });

  it("offers It's on after all only when canResume", () => {
    const cancelled = { gameStatus: GameStatus.CANCELLED };
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame(cancelled)} />);
    expect(screen.queryByRole("button", { name: "It's on after all" })).not.toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame({ ...cancelled, canResume: true })} />);
    expect(screen.getByRole("button", { name: "It's on after all" })).toBeInTheDocument();
  });

  describe("somebody who runs the game and can't make it", () => {
    const cannotCome = {
      visibility: GameVisibility.PRIVATE,
      startDate: hoursFromNow(48),
      viewerAthlete: viewer(GameAnswer.OUT),
      canCancel: true,
      canManageEditors: true,
    };
    const buttons = () => screen.getAllByRole("button").map((button) => button.textContent);

    it.each([
      ["both acts", {}, ["Cancel the game", "Manage Editors", ""]],
      ["only to cancel", { canManageEditors: false }, ["Cancel the game", ""]],
      ["only the editors", { canCancel: false }, ["Manage Editors", ""]],
    ])("reads that they still run it, with %s when that is allowed", (_what, allowed, shown) => {
      render(<GameDetailActions isSignedIn game={makeGame({ ...cannotCome, ...allowed })} />);
      expect(screen.getByRole("status")).toHaveTextContent("You still run this game");
      expect(buttons()).toEqual(shown);
    });

    it.each([
      ["is in", { viewerAthlete: viewer(GameAnswer.IN) }],
      ["waits for a place", { viewerAthlete: viewer(GameAnswer.WAITING, 1) }],
      ["has not answered", { viewerAthlete: viewer(null) }],
      ["is not in the game", { viewerAthlete: null }],
      ["may do neither", { canCancel: false, canManageEditors: false }],
      ["looks at a cancelled game", { gameStatus: GameStatus.CANCELLED, canCancel: false }],
      ["looks at a game whose start has passed", { startDate: hoursFromNow(-1) }],
    ])("says nothing to somebody who %s", (_who, game) => {
      render(<GameDetailActions isSignedIn game={makeGame({ ...cannotCome, ...game })} />);
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(buttons()).toEqual([""]);
    });

    it.each([
      ["Cancel the game", "cancel-dialog"],
      ["Manage Editors", "editors-dialog"],
    ])("opens from %s what the menu opens", (name, dialog) => {
      render(<GameDetailActions isSignedIn game={makeGame(cannotCome)} />);
      fireEvent.click(screen.getByRole("button", { name }));
      expect(screen.getByTestId(dialog)).toBeInTheDocument();
    });
  });

  describe("start, on after all, close and open for players", () => {
    const everything = makeGame({
      canStart: true,
      canEnd: true,
      canResume: true,
      canFinalizeResults: true,
      canUnfinalizeResults: true,
    });

    const pressStart = () => fireEvent.click(screen.getByRole("button", { name: "Start Game" }));
    const pressResume = () =>
      fireEvent.click(screen.getByRole("button", { name: "It's on after all" }));
    const pressMenuItem = (name: string) => () => {
      openMenu();
      fireEvent.click(screen.getByRole("menuitem", { name }));
    };

    it.each([
      ["Start Game", startGame, pressStart, "Starting…", []],
      ["It's on after all", resumeGame, pressResume, "Start Game", []],
      [
        "Close for Players",
        finalizeGameResults,
        pressMenuItem("Close for Players"),
        "Start Game",
        ["game.live.closedForPlayers"],
      ],
      [
        "Open for Players",
        unfinalizeGameResults,
        pressMenuItem("Open for Players"),
        "Start Game",
        ["game.live.openForPlayers"],
      ],
    ])(
      "%s sends its own change, disables every button until it is answered, and says so only when the page does not show it",
      async (_name, action, press, startText, said) => {
        const answer = Promise.withResolvers<never>();
        vi.mocked(action).mockReturnValue(answer.promise);
        render(<GameDetailActions isSignedIn game={everything} />);

        press();
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

        for (const name of [startText, "End Game", "It's on after all", "More options"]) {
          expect(screen.getByRole("button", { name })).toBeDisabled();
        }

        await act(async () => answer.resolve({ kind: "worked", data: {} } as never));

        for (const name of ["Start Game", "End Game", "More options"]) {
          expect(screen.getByRole("button", { name })).toBeEnabled();
        }
        expect(action).toHaveBeenCalledExactlyOnceWith("alice", "1");
        expect(vi.mocked(toast.add).mock.calls.map(([{ title }]) => title)).toEqual(said);
      },
    );
  });

  it("closes the delete question when the person may no longer delete", () => {
    const { rerender } = render(<GameDetailActions isSignedIn game={makeGame({ canDelete: true })} />);
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete/i }));
    expect(screen.getByTestId("delete-dialog")).toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame()} />);

    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();

    rerender(<GameDetailActions isSignedIn game={makeGame({ canDelete: true })} />);

    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();
  });

  describe("End Game", () => {
    function pressEnd() {
      render(
        <GameDetailActions
          isSignedIn
          game={makeGame({
            gameStatus: GameStatus.IN_PROGRESS,
            canEnd: true,
            canUpdate: true,
          })}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "End Game" }));
      return within(screen.getByRole("alertdialog", { name: "End this game?" }));
    }

    it("ends the game once it is confirmed, without a message, because the page shows the change", async () => {
      vi.mocked(endGame).mockResolvedValue({
        kind: "worked",
        data: { __typename: "EndGameResponse" },
      });

      const dialog = pressEnd();
      expect(endGame).not.toHaveBeenCalled();
      fireEvent.click(dialog.getByRole("button", { name: "End Game" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(endGame).toHaveBeenCalledExactlyOnceWith("alice", "1");
      expect(toast.add).not.toHaveBeenCalled();
    });

    it("sends nothing when it is cancelled, and gives the focus back", async () => {
      const dialog = pressEnd();
      fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(endGame).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.getByRole("button", { name: "End Game" })).toHaveFocus());
    });

    it("moves the focus into the page when the ended game shows no status", async () => {
      const answer = Promise.withResolvers<Awaited<ReturnType<typeof endGame>>>();
      vi.mocked(endGame).mockReturnValue(answer.promise);
      const page = (gameStatus: GameStatus, canEnd: boolean) => (
        <main id="main-content">
          <button>Back to Games</button>
          <GameDetailActions isSignedIn game={makeGame({ gameStatus, canEnd })} />
        </main>
      );
      const { rerender } = render(page(GameStatus.IN_PROGRESS, true));
      fireEvent.click(screen.getByRole("button", { name: "End Game" }));
      fireEvent.click(
        within(screen.getByRole("alertdialog")).getByRole("button", { name: "End Game" }),
      );

      rerender(page(GameStatus.COMPLETE, false));
      await act(async () =>
        answer.resolve({ kind: "worked", data: { __typename: "EndGameResponse" } }),
      );

      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Back to Games" })).toHaveFocus(),
      );
    });

    it("stays open and takes no second press while it is saving", async () => {
      const answer = Promise.withResolvers<Awaited<ReturnType<typeof endGame>>>();
      vi.mocked(endGame).mockReturnValue(answer.promise);

      const dialog = pressEnd();
      fireEvent.click(dialog.getByRole("button", { name: "End Game" }));

      const ending = dialog.getByRole("button", { name: "Ending…" });
      expect(ending).toHaveAttribute("aria-disabled", "true");
      expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
      fireEvent.click(ending);
      fireEvent.keyDown(ending, { key: "Escape" });
      expect(endGame).toHaveBeenCalledOnce();
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();

      await act(async () =>
        answer.resolve({ kind: "worked", data: { __typename: "EndGameResponse" } }),
      );
    });

    it("closes and says so when it is refused", async () => {
      vi.mocked(endGame).mockResolvedValue({
        kind: "refused",
        error: { __typename: "RefusedError", reference: "reference-1" },
      });

      const dialog = pressEnd();
      fireEvent.click(dialog.getByRole("button", { name: "End Game" }));

      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "That's no longer possible.",
        type: "error",
      });
      expect(screen.getByRole("button", { name: "End Game" })).toBeEnabled();
    });
  });
});
