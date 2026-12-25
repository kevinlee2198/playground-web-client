import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/app/[locale]/game/score-actions", () => ({ saveGameScore: vi.fn() }));

import { GameScoreBlock } from "@/components/game/game-score-block";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { toast } from "@/components/ui/toast";
import { GameStatus } from "@/graphql/enums.generated";
import type { SideScoreFragment } from "@/graphql/game.generated";
import {
  mockTeam,
  pointsScore,
  setsScore,
  tennisDoubles,
} from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

function sides(
  scoreA: SideScoreFragment | null,
  scoreB: SideScoreFragment | null,
): GameDetailFragment["participants"] {
  return {
    edges: [
      { node: mockTeam({ id: "10", name: "Team Alpha", score: scoreA }) },
      { node: mockTeam({ id: "11", name: "Team Beta", score: scoreB }) },
    ],
  };
}

const aWinner = sides(pointsScore(45), pointsScore(38));
const equalTotals = sides(setsScore(1, [25, 25]), setsScore(1, [20, 18]));
const oneSideWithoutScore = sides(pointsScore(45), null);
const noScore = sides(null, null);

function block(overrides: Partial<GameDetailFragment> = {}) {
  return (
    <GameScoreBlock
      game={basketballGameDetail({ canUpdate: true, ...overrides })}
      statusPill={
        <span id="game-status" tabIndex={-1}>
          The status
        </span>
      }
    />
  );
}

function editButton() {
  return screen.queryByRole("button", { name: "Edit Score" });
}

function addButton() {
  return screen.queryByRole("button", { name: "Add Score" });
}

function openForm(overrides?: Partial<GameDetailFragment>) {
  const view = renderWithMessages(block(overrides));
  fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));
  return view;
}

beforeEach(() => {
  vi.mocked(toast.add).mockReset();
});

describe("GameScoreBlock", () => {
  it("shows the score with the status", () => {
    renderWithMessages(block());

    expect(screen.getByText("45")).toBeInTheDocument();
    expect(screen.getByText("38")).toBeInTheDocument();
    expect(screen.getByText("The status")).toBeInTheDocument();
  });

  it("asks for participants when there are fewer than two", () => {
    renderWithMessages(block({ participants: { edges: oneSideWithoutScore.edges.slice(1) } }));

    expect(screen.getByText("Add participants to track scores")).toBeInTheDocument();
    expect(editButton()).toBeNull();
  });

  it.each([
    [GameStatus.SCHEDULED, true, false],
    [GameStatus.IN_PROGRESS, true, true],
    [GameStatus.COMPLETE, true, true],
    [GameStatus.FINALIZED, true, false],
    [GameStatus.CANCELLED, true, false],
    [GameStatus.FORFEITED, true, false],
    [GameStatus.IN_PROGRESS, false, false],
    [GameStatus.COMPLETE, false, false],
  ])("of a %s game, with canUpdate %s, offers to enter the score: %s", (gameStatus, canUpdate, offers) => {
    const { rerender } = renderWithMessages(block({ gameStatus, canUpdate }));
    expect(editButton() !== null).toBe(offers);
    expect(addButton()).toBeNull();

    for (const participants of [noScore, oneSideWithoutScore]) {
      rerender(block({ gameStatus, canUpdate, participants }));
      expect(addButton() !== null).toBe(offers);
      expect(editButton()).toBeNull();
    }
  });

  it.each<[GameStatus, string[], string[], string[]]>([
    [GameStatus.SCHEDULED, [], [], []],
    [GameStatus.IN_PROGRESS, [], [], []],
    [GameStatus.COMPLETE, ["Winner"], ["Tie"], ["No score recorded"]],
    [GameStatus.FINALIZED, ["Winner"], ["Tie"], ["No score recorded"]],
    [GameStatus.CANCELLED, [], [], []],
    [GameStatus.FORFEITED, [], [], []],
  ])(
    "of a %s game says %j with different totals, %j with equal ones and %j without a score",
    (gameStatus, different, equal, missing) => {
      const said = (participants: GameDetailFragment["participants"]) => {
        const { unmount } = renderWithMessages(block({ gameStatus, participants }));
        const texts = ["Winner", "Tie", "No score recorded"].filter((text) =>
          screen.queryByText(text),
        );
        unmount();
        return texts;
      };

      expect(said(aWinner)).toEqual(different);
      expect(said(equalTotals)).toEqual(equal);
      expect(said(sides(pointsScore(0), pointsScore(0)))).toEqual(equal);
      expect(said(oneSideWithoutScore)).toEqual(missing);
      expect(said(noScore)).toEqual(missing);
    },
  );

  it("opens the form with Add Score, and Cancel brings the focus back to it", async () => {
    renderWithMessages(block({ participants: noScore }));
    fireEvent.click(screen.getByRole("button", { name: "Add Score" }));
    await waitFor(() => expect(screen.getByLabelText("Team Alpha")).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(addButton()).toHaveFocus());
  });

  it("keeps the focus on the button when a first score arrives", () => {
    const { rerender } = renderWithMessages(block({ participants: noScore }));
    addButton()?.focus();

    rerender(block());

    expect(editButton()).toHaveFocus();
  });

  it("opens the form in place of the score, and Cancel brings the score and the button back", async () => {
    openForm();
    expect(screen.queryByText("45")).toBeNull();
    await waitFor(() => expect(screen.getByLabelText("Team Alpha")).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByText("45")).toBeInTheDocument();
    await waitFor(() => expect(editButton()).toHaveFocus());
  });

  it("focuses the first button of a score form that has no input yet", async () => {
    renderWithMessages(block({ ...tennisDoubles, participants: noScore }));
    fireEvent.click(screen.getByRole("button", { name: "Add Score" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Add Set" })).toHaveFocus());
  });

  it.each([
    [GameStatus.IN_PROGRESS, "polite", "true"],
    [GameStatus.COMPLETE, null, null],
  ])("of a %s game has aria-live %s", (gameStatus, live, atomic) => {
    const { container } = renderWithMessages(block({ gameStatus }));

    expect(container.firstElementChild?.getAttribute("aria-live")).toBe(live);
    expect(container.firstElementChild?.getAttribute("aria-atomic")).toBe(atomic);
  });

  it("shows the matchup with the status when a side has no score", () => {
    renderWithMessages(block({ participants: oneSideWithoutScore }));

    expect(screen.getByText("Team Alpha vs Team Beta")).toHaveClass("max-w-full", "wrap-anywhere");
    expect(screen.getByText("The status")).toBeInTheDocument();
    expect(screen.queryByText("45")).toBeNull();
  });

  it("shows the score of a sport it does not know, without the button", () => {
    renderWithMessages(block(unknownSport));

    expect(screen.getByText("45")).toBeInTheDocument();
    expect(editButton()).toBeNull();
  });

  it("shows only the matchup for a score of a kind it does not know", () => {
    renderWithMessages(
      block({ gameStatus: GameStatus.COMPLETE, participants: unknownScoreSides }),
    );

    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
    expect(screen.queryByText("No score recorded")).toBeNull();
  });

  it.each<[string, Partial<GameDetailFragment>]>([
    ["the person may no longer update the game", { canUpdate: false }],
    ["the game is forfeited", { gameStatus: GameStatus.FORFEITED }],
  ])("closes the form for good when %s", async (_case, change) => {
    const { rerender } = openForm();

    rerender(block(change));

    await waitFor(() => expect(screen.queryByRole("button", { name: "Save Score" })).toBeNull());
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });

    rerender(block());
    expect(screen.queryByRole("button", { name: "Save Score" })).toBeNull();
    expect(editButton()).toBeInTheDocument();
  });
});
