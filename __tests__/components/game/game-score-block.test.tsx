import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/app/[locale]/game/score-actions", () => ({ saveGameScore: vi.fn() }));

import { GameScoreBlock } from "@/components/game/game-score-block";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { toast } from "@/components/ui/toast";
import { GameStatus } from "@/graphql/enums.generated";
import { mockTeam, pointsScore, tennisDoubles } from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

const oneSideWithoutScore: GameDetailFragment["participants"] = {
  edges: [
    { node: mockTeam({ id: "10", name: "Team Alpha", score: pointsScore(45) }) },
    { node: mockTeam({ id: "11", name: "Team Beta" }) },
  ],
};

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
    expect(screen.queryByText("No score recorded")).toBeNull();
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
    [GameStatus.IN_PROGRESS, false, false],
  ])("of a %s game, with canUpdate %s, offers to edit the score: %s", (gameStatus, canUpdate, offers) => {
    renderWithMessages(block({ gameStatus, canUpdate }));

    expect(editButton() !== null).toBe(offers);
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
    openForm({ ...tennisDoubles, participants: oneSideWithoutScore });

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

  it("shows the matchup and No score recorded when a side has no score", () => {
    renderWithMessages(
      block({ gameStatus: GameStatus.COMPLETE, participants: oneSideWithoutScore }),
    );

    expect(screen.getByText("Team Alpha vs Team Beta")).toHaveClass("max-w-full", "wrap-anywhere");
    expect(screen.getByText("No score recorded")).toBeInTheDocument();
    expect(screen.getByText("The status")).toBeInTheDocument();
    expect(screen.queryByText("45")).toBeNull();
    expect(editButton()).toBeInTheDocument();
  });

  it("shows the score of a sport it does not know, without the button", () => {
    renderWithMessages(block(unknownSport));

    expect(screen.getByText("45")).toBeInTheDocument();
    expect(editButton()).toBeNull();
  });

  it("shows only the matchup for a score of a kind it does not know", () => {
    renderWithMessages(block({ participants: unknownScoreSides }));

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
