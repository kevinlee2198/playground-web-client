import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/features/game-page/score-actions", () => ({ saveGameScore: vi.fn() }));

import { GameScoreBlock } from "@/features/game-page/game-score-block";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { toast } from "@/components/ui/toast";
import { GameResultState, GameStatus, StatEntryMode } from "@/graphql/enums.generated";
import {
  mockResult,
  mockTeam,
  pointsScore,
  setsScore,
  tennisDoubles,
  tennisScore,
} from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { teamSides } from "../../helpers/team-sides";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

const aWinner = teamSides(pointsScore(45), pointsScore(38));
const equalTotals = teamSides(setsScore(1, [25, 25]), setsScore(1, [20, 18]));
const oneSideWithoutScore = teamSides(pointsScore(45), null);
const noScore = teamSides(null, null);
const gamma = mockTeam({ id: "12", name: "Team Gamma" });

function block(overrides: Partial<GameDetailFragment> = {}) {
  return (
    <GameScoreBlock
      game={basketballGameDetail({ canEnterResult: true, ...overrides })}
      statusPill={
        <span id="game-status" tabIndex={-1}>
          The status
        </span>
      }
    />
  );
}

function listed() {
  return screen.getAllByRole("listitem").map((side) => side.textContent);
}

function editButton() {
  return screen.queryByRole("button", { name: /^Change (Score|Result)$/ });
}

function addButton() {
  return screen.queryByRole("button", { name: /^Enter (Score|Result)$/ });
}

function openForm(overrides?: Partial<GameDetailFragment>) {
  const view = renderWithMessages(block(overrides));
  fireEvent.click(screen.getByRole("button", { name: /^(Change|Enter) Score$/ }));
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

  it("asks for participants, and says nothing else, when there are none", () => {
    const { container } = renderWithMessages(block({ sides: [] }));

    expect(container).toHaveTextContent(/^Add participants to track scores$/);
  });

  it("lists the only side and asks for participants, without a button or a missing score", () => {
    renderWithMessages(block({ gameStatus: GameStatus.COMPLETE, sides: noScore.slice(1) }));

    expect(listed()).toEqual(["Team Beta"]);
    expect(screen.getByText("The status")).toBeInTheDocument();
    expect(screen.getByText("Add participants to track scores")).toBeInTheDocument();
    expect(addButton()).toBeNull();
  });

  it("lists three sides with their totals and no opponents, and does not offer to enter a score", () => {
    renderWithMessages(block({ sides: [...aWinner, gamma] }));

    expect(listed()).toEqual(["Team Alpha45", "Team Beta38", "Team Gamma"]);
    expect(screen.getByText("The status")).toBeInTheDocument();
    expect(screen.queryByText(/ vs /)).toBeNull();
    expect(editButton()).toBeNull();
    expect(addButton()).toBeNull();
  });

  it.each([
    [GameStatus.IN_PROGRESS, true, true],
    [GameStatus.COMPLETE, true, true],
    [GameStatus.IN_PROGRESS, false, false],
    [GameStatus.COMPLETE, false, false],
  ])("of a %s game, with canEnterResult %s, offers to enter the score: %s", (gameStatus, canEnterResult, offers) => {
    const { rerender } = renderWithMessages(block({ gameStatus, canEnterResult }));
    expect(editButton() !== null).toBe(offers);
    expect(addButton()).toBeNull();

    for (const sides of [noScore, oneSideWithoutScore]) {
      rerender(block({ gameStatus, canEnterResult, sides }));
      expect(addButton() !== null).toBe(offers);
      expect(editButton()).toBeNull();
    }
  });

  it("does not offer the score to somebody who may edit the game but not enter the result", () => {
    renderWithMessages(block({ canEnterResult: false, canUpdate: true }));

    expect(editButton()).toBeNull();
  });

  it("offers to edit the score when only managers enter the statistics", () => {
    renderWithMessages(block({ statEntryMode: StatEntryMode.MANAGER_ONLY }));

    expect(editButton()).toBeInTheDocument();
  });

  it.each<[GameStatus, string[], string[]]>([
    [GameStatus.IN_PROGRESS, [], []],
    [GameStatus.COMPLETE, ["Winner"], ["Tie"]],
  ])(
    "of a %s game says %j with different totals, %j with equal ones and nothing without a score",
    (gameStatus, different, equal) => {
      const said = (sides: GameDetailFragment["sides"]) => {
        const { unmount } = renderWithMessages(block({ gameStatus, sides }));
        const texts = ["Winner", "Tie"].filter((text) => screen.queryByText(text));
        unmount();
        return texts;
      };

      expect(said(aWinner)).toEqual(different);
      expect(said(equalTotals)).toEqual(equal);
      expect(said(teamSides(pointsScore(0), pointsScore(0)))).toEqual(equal);
      expect(said(oneSideWithoutScore)).toEqual([]);
      expect(said(noScore)).toEqual([]);
    },
  );

  it("takes the winner from the server, not from the totals", () => {
    renderWithMessages(
      block({ gameStatus: GameStatus.COMPLETE, sides: aWinner, winnerSide: { id: "11" } }),
    );

    expect(screen.getByText("Winner").closest("p")).toHaveTextContent("Team Beta");
  });

  it.each([
    [
      "one team forfeited",
      { state: GameResultState.FORFEIT, isStated: true },
      { id: "10" },
      "Team Alpha win.",
    ],
    [
      "both teams forfeited",
      { state: GameResultState.FORFEIT, isStated: true },
      null,
      "Both teams lose.",
    ],
    ["nobody counted", { isStated: true }, { id: "10" }, "Team Alpha won. Nobody counted."],
  ])("says what the result is when %s", (_what, result, winnerSide, sentence) => {
    renderWithMessages(
      block({
        gameStatus: GameStatus.COMPLETE,
        result: mockResult(result),
        winnerSide,
        sides: noScore,
      }),
    );

    expect(screen.getByText(sentence)).toBeInTheDocument();
  });

  it("keeps the focus on the button when a first score arrives", () => {
    const { rerender } = renderWithMessages(block({ sides: noScore }));
    addButton()?.focus();

    rerender(block());

    expect(editButton()).toHaveFocus();
  });

  it("moves the focus from the button to the status when the person may no longer edit", () => {
    const { rerender } = renderWithMessages(block());
    editButton()?.focus();

    rerender(block({ canEnterResult: false }));

    expect(screen.getByText("The status")).toHaveFocus();
  });

  it.each([
    ["Change Score", "45", aWinner],
    ["Enter Score", "Team Alpha vs Team Beta", noScore],
  ])(
    "%s opens the form in place of %s, and Cancel brings both back with the focus on the button",
    async (name, shown, sides) => {
      openForm({ sides });
      expect(screen.queryByText(shown)).toBeNull();
      await waitFor(() => expect(screen.getByLabelText("Team Alpha")).toHaveFocus());

      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(screen.getByText(shown)).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole("button", { name })).toHaveFocus());
    },
  );

  it("keeps typed numbers when an event changes the score, and starts again when it replaces a side", () => {
    const { rerender } = openForm();
    fireEvent.change(screen.getByLabelText("Team Alpha"), { target: { value: "51" } });

    rerender(block({ revision: 1, sides: teamSides(pointsScore(47), pointsScore(40)) }));
    expect(screen.getByLabelText("Team Alpha")).toHaveValue(51);

    const [, beta] = aWinner;
    rerender(block({ revision: 2, sides: [beta, gamma] }));
    expect(screen.getByLabelText("Team Beta")).toHaveValue(38);
    expect(screen.getByLabelText("Team Gamma")).toHaveValue(0);
  });

  it("opens a score of sets with the focus in its first set", async () => {
    openForm({ ...tennisDoubles, sides: noScore });

    await waitFor(() =>
      expect(screen.getByRole("spinbutton", { name: "Team Alpha, Set 1" })).toHaveFocus(),
    );
  });

  it("opens the sets of a score with the focus in the last one", async () => {
    openForm({
      ...tennisDoubles,
      sides: teamSides(tennisScore(1, [6, 3]), tennisScore(1, [4, 6])),
    });

    await waitFor(() =>
      expect(screen.getByRole("spinbutton", { name: "Team Alpha, Set 2" })).toHaveFocus(),
    );
  });

  it.each([
    [GameStatus.IN_PROGRESS, "polite", "true"],
    [GameStatus.COMPLETE, null, null],
  ])("of a %s game has aria-live %s", (gameStatus, live, atomic) => {
    const { container } = renderWithMessages(block({ gameStatus }));

    expect(container.firstElementChild?.getAttribute("aria-live")).toBe(live);
    expect(container.firstElementChild?.getAttribute("aria-atomic")).toBe(atomic);
  });

  it("is no live region while its form is open", () => {
    const { container } = openForm({ gameStatus: GameStatus.IN_PROGRESS });

    expect(container.firstElementChild).not.toHaveAttribute("aria-live");
    expect(container.firstElementChild).not.toHaveAttribute("aria-atomic");
  });

  it("shows the matchup with the status when a side has no score", () => {
    renderWithMessages(block({ sides: oneSideWithoutScore }));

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
    renderWithMessages(block({ gameStatus: GameStatus.COMPLETE, sides: unknownScoreSides }));

    expect(screen.getByText("Team Alpha vs Team Beta")).toBeInTheDocument();
  });

  it.each<[string, Partial<GameDetailFragment>]>([
    ["the person may no longer enter the result", { canEnterResult: false }],
    ["a side left", { sides: aWinner.slice(1) }],
    ["a third side joined", { sides: [...aWinner, gamma] }],
  ])("closes the form for good when %s", async (_case, change) => {
    const { rerender } = openForm();

    rerender(block(change));

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "That's no longer possible. This page now shows the latest.",
        type: "error",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save Score" })).toBeNull());

    rerender(block());
    expect(screen.queryByRole("button", { name: "Save Score" })).toBeNull();
    expect(editButton()).toBeInTheDocument();
  });
});
