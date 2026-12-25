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
      "common.actions.moreOptions": "More options",
      "common.actions.cancel": "Cancel",
      "game.endConfirmation.title": "End this game?",
      "game.editors.title": "Manage Editors",
      "game.actions.finalizeResults": "Confirm Results",
      "game.actions.unfinalizeResults": "Reopen Results",
      "invitations.inviteUsers": "Invite Users",
      refused: "That's no longer possible.",
    };
    return map[key] ?? key;
  },
}));

vi.mock("@/components/game/live/game-detail-client", () => ({
  useGameLiveContext: () => null,
}));

vi.mock("@/app/[locale]/game/actions", () => ({
  startGame: vi.fn(),
  endGame: vi.fn(),
  finalizeGameResults: vi.fn(),
  unfinalizeGameResults: vi.fn(),
  updateGame: vi.fn(),
}));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

vi.mock("@/components/game/delete-game-dialog", () => ({
  DeleteGameDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="delete-dialog">Delete Dialog</div> : null,
}));

vi.mock("@/components/game/manage-editors-dialog", () => ({
  ManageEditorsDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="editors-dialog">Editors Dialog</div> : null,
}));

vi.mock("@/components/game/update-game-form", () => ({
  UpdateGameForm: ({
    isStartEditable,
    change: [, send],
  }: Pick<Parameters<typeof UpdateGameForm>[0], "isStartEditable" | "change">) => (
    <div data-testid="update-form">
      {isStartEditable ? "Start editable" : "Start fixed"}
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
  startGame,
  unfinalizeGameResults,
  updateGame,
} from "@/app/[locale]/game/actions";
import { GameDetailActions } from "@/components/game/game-detail-actions";
import type { UpdateGameForm } from "@/components/game/update-game-form";
import { toast } from "@/components/ui/toast";
import {
  GameRole,
  GameStatus,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { gameViewerCan } from "../../helpers/game-viewer-can";
import { plannedGameFields } from "../../helpers/planned-game-fields";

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
    viewerGameRole: GameRole.OWNER,
    viewerCan: gameViewerCan(),
    visibility: GameVisibility.PUBLIC,
    statEntryMode: StatEntryMode.OPEN,
    viewerInvitation: null,
    location: null,
    participants: { edges: [] },
    ...plannedGameFields,
    ...overrides,
  };
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: /More options/i }));
}

describe("GameDetailActions", () => {
  it("renders nothing when every flag is false", () => {
    const { container } = render(<GameDetailActions game={makeGame()} />);
    expect(container.firstChild).toBeNull();
  });

  it("keeps an open dialog mounted when the flags flip to all false", () => {
    const { rerender } = render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ update: true }) })} />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(screen.getByTestId("update-form")).toBeInTheDocument();
    rerender(<GameDetailActions game={makeGame({ viewerCan: gameViewerCan() })} />);
    expect(screen.getByTestId("update-form")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /More options/i })).not.toBeInTheDocument();
  });

  it("keeps the edit dialog open while it is saving, and closes it on Escape after a failure", async () => {
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof updateGame>>>();
    vi.mocked(updateGame).mockReturnValue(answer.promise);
    render(<GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ update: true }) })} />);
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

  it("renders nothing when every flag is false even for an OWNER role", () => {
    const { container } = render(
      <GameDetailActions game={makeGame({ viewerGameRole: GameRole.OWNER })} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders actions for a viewer with no GameRole when viewerCan.start is true", () => {
    render(
      <GameDetailActions
        game={makeGame({
          viewerGameRole: null,
          viewerCan: gameViewerCan({ start: true, update: true }),
        })}
      />,
    );
    expect(screen.getByRole("button", { name: /Start Game/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /More options/i })).toBeInTheDocument();
  });

  it("hides the overflow trigger when no menu item is allowed", () => {
    render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ start: true }) })} />,
    );
    expect(screen.getByRole("button", { name: /Start Game/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /More options/i })).not.toBeInTheDocument();
  });

  it("renders End button only from viewerCan.end", () => {
    render(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.IN_PROGRESS,
          viewerCan: gameViewerCan({ end: true }),
        })}
      />,
    );
    expect(screen.getByRole("button", { name: /End Game/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Start Game/i })).not.toBeInTheDocument();
  });

  it("swaps Start for End when flags change", () => {
    const { rerender } = render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ start: true }) })} />,
    );
    expect(screen.getByRole("button", { name: /Start Game/i })).toBeInTheDocument();
    rerender(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.IN_PROGRESS,
          viewerCan: gameViewerCan({ end: true }),
        })}
      />,
    );
    expect(screen.queryByRole("button", { name: /Start Game/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /End Game/i })).toBeInTheDocument();
  });

  it("shows Edit only from viewerCan.update", () => {
    render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ update: true }) })} />,
    );
    openMenu();
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Manage Editors/i })).not.toBeInTheDocument();
  });

  it("shows Invite only from viewerCan.invite", () => {
    const { rerender } = render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ update: true }) })} />,
    );
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /Invite Users/i })).not.toBeInTheDocument();
    rerender(
      <GameDetailActions
        game={makeGame({ viewerCan: gameViewerCan({ update: true, invite: true }) })}
      />,
    );
    expect(screen.getByRole("menuitem", { name: /Invite Users/i })).toBeInTheDocument();
  });

  it("shows Confirm Results only when finalizeResults", () => {
    const { rerender } = render(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          viewerCan: gameViewerCan({ update: true }),
        })}
      />,
    );
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /Confirm Results/i })).not.toBeInTheDocument();
    rerender(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          viewerCan: gameViewerCan({ finalizeResults: true }),
        })}
      />,
    );
    expect(screen.getByRole("menuitem", { name: /Confirm Results/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Reopen Results/i })).not.toBeInTheDocument();
  });

  it("shows Reopen Results only when unfinalizeResults", () => {
    const { rerender } = render(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.FINALIZED,
          viewerCan: gameViewerCan({ update: true }),
        })}
      />,
    );
    openMenu();
    expect(screen.queryByRole("menuitem", { name: /Reopen Results/i })).not.toBeInTheDocument();
    rerender(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.FINALIZED,
          viewerCan: gameViewerCan({ unfinalizeResults: true }),
        })}
      />,
    );
    expect(screen.getByRole("menuitem", { name: /Reopen Results/i })).toBeInTheDocument();
  });

  it("shows Manage Editors and Delete only from their flags", () => {
    const { rerender } = render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ manageEditors: true }) })} />,
    );
    openMenu();
    expect(screen.getByRole("menuitem", { name: /Manage Editors/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Delete/i })).not.toBeInTheDocument();
    rerender(
      <GameDetailActions
        game={makeGame({ viewerCan: gameViewerCan({ manageEditors: true, delete: true }) })}
      />,
    );
    expect(screen.getByRole("menuitem", { name: /Delete/i })).toBeInTheDocument();
  });

  it("shows only server-granted controls on a cancelled game", () => {
    render(
      <GameDetailActions
        game={makeGame({
          gameStatus: GameStatus.CANCELLED,
          viewerGameRole: GameRole.OWNER,
          viewerCan: gameViewerCan({ manageEditors: true }),
        })}
      />,
    );
    expect(screen.queryByRole("button", { name: /Start Game/i })).not.toBeInTheDocument();
    openMenu();
    expect(screen.getAllByRole("menuitem")).toHaveLength(1);
    expect(screen.getByRole("menuitem", { name: /Manage Editors/i })).toBeInTheDocument();
  });

  it("renders no separator when Delete is the only menu item", () => {
    render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ delete: true }) })} />,
    );
    openMenu();
    expect(screen.getByRole("menuitem", { name: /Delete/i })).toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("renders a separator before Delete when another item is allowed", () => {
    render(
      <GameDetailActions
        game={makeGame({ viewerCan: gameViewerCan({ update: true, delete: true }) })}
      />,
    );
    openMenu();
    expect(screen.getByRole("separator")).toBeInTheDocument();
  });

  it("all action buttons have min-h-11 class for 44px touch targets", () => {
    render(
      <GameDetailActions
        game={makeGame({ viewerCan: gameViewerCan({ start: true, update: true }) })}
      />,
    );
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveClass("min-h-11");
    }
  });

  it("opens delete dialog when Delete is clicked", () => {
    render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ delete: true }) })} />,
    );
    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete/i }));
    expect(screen.getByTestId("delete-dialog")).toBeInTheDocument();
  });

  it("opens editors dialog when Manage Editors is clicked", () => {
    render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ manageEditors: true }) })} />,
    );
    expect(screen.queryByTestId("editors-dialog")).not.toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Manage Editors/i }));
    expect(screen.getByTestId("editors-dialog")).toBeInTheDocument();
  });

  it("opens update dialog with form when Edit is clicked", () => {
    render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ update: true }) })} />,
    );
    expect(screen.queryByTestId("update-form")).not.toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(screen.getByTestId("update-form")).toBeInTheDocument();
  });

  it.each([
    ["editable for a planned game", null, "Start editable"],
    [
      "fixed for a game recorded after it was played",
      { recordedAt: "2026-03-11T02:00:00Z", recordedBy: null },
      "Start fixed",
    ],
  ])("keeps the start date %s", (_what, recording, shown) => {
    render(
      <GameDetailActions
        game={makeGame({ recording, viewerCan: gameViewerCan({ update: true }) })}
      />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));

    expect(screen.getByTestId("update-form")).toHaveTextContent(shown);
  });

  describe("start, confirm and reopen", () => {
    const everything = makeGame({
      viewerCan: gameViewerCan({
        start: true,
        end: true,
        finalizeResults: true,
        unfinalizeResults: true,
      }),
    });

    const pressStart = () => fireEvent.click(screen.getByRole("button", { name: "Start Game" }));
    const pressMenuItem = (name: string) => () => {
      openMenu();
      fireEvent.click(screen.getByRole("menuitem", { name }));
    };

    it.each([
      ["Start Game", startGame, pressStart, "Starting…"],
      ["Confirm Results", finalizeGameResults, pressMenuItem("Confirm Results"), "Start Game"],
      ["Reopen Results", unfinalizeGameResults, pressMenuItem("Reopen Results"), "Start Game"],
    ])(
      "%s sends its own change and disables every button until it is answered, without a message",
      async (_name, action, press, startText) => {
        const answer = Promise.withResolvers<never>();
        vi.mocked(action).mockReturnValue(answer.promise);
        render(<GameDetailActions game={everything} />);

        press();
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

        for (const name of [startText, "End Game", "More options"]) {
          expect(screen.getByRole("button", { name })).toBeDisabled();
        }

        await act(async () => answer.resolve({ kind: "worked", data: {} } as never));

        for (const name of ["Start Game", "End Game", "More options"]) {
          expect(screen.getByRole("button", { name })).toBeEnabled();
        }
        expect(action).toHaveBeenCalledExactlyOnceWith("alice", "1");
        expect(toast.add).not.toHaveBeenCalled();
      },
    );
  });

  it("closes the delete question when the person may no longer delete", () => {
    const { rerender } = render(
      <GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ delete: true }) })} />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Delete/i }));
    expect(screen.getByTestId("delete-dialog")).toBeInTheDocument();

    rerender(<GameDetailActions game={makeGame()} />);

    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();

    rerender(<GameDetailActions game={makeGame({ viewerCan: gameViewerCan({ delete: true }) })} />);

    expect(screen.queryByTestId("delete-dialog")).not.toBeInTheDocument();
  });

  describe("End Game", () => {
    function pressEnd() {
      render(
        <GameDetailActions
          game={makeGame({
            gameStatus: GameStatus.IN_PROGRESS,
            viewerCan: gameViewerCan({ end: true, update: true }),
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
      const page = (gameStatus: GameStatus, end: boolean) => (
        <main id="main-content">
          <button>Back to Games</button>
          <GameDetailActions game={makeGame({ gameStatus, viewerCan: gameViewerCan({ end }) })} />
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
