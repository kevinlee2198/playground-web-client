import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/app/[locale]/game/score-actions", () => ({ saveGameScore: vi.fn() }));

import { GameScoreBlock } from "@/components/game/game-score-block";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { toast } from "@/components/ui/toast";
import { GameStatus, StatEntryMode } from "@/graphql/enums.generated";
import {
  mockTeam,
  pointsScore,
  setsScore,
  tennisDoubles,
} from "../../../tests/fixtures/mock-data/games";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { teamSides } from "../../helpers/team-sides";
import { unknownScoreSides, unknownSport } from "../../helpers/unknown-sport";

const aWinner = teamSides(pointsScore(45), pointsScore(38));
const equalTotals = teamSides(setsScore(1, [25, 25]), setsScore(1, [20, 18]));
const oneSideWithoutScore = teamSides(pointsScore(45), null);
const noScore = teamSides(null, null);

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
  fireEvent.click(screen.getByRole("button", { name: /^(Edit|Add) Score$/ }));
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

  it("offers to edit the score when only managers enter the statistics", () => {
    renderWithMessages(block({ statEntryMode: StatEntryMode.MANAGER_ONLY }));

    expect(editButton()).toBeInTheDocument();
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
      expect(said(teamSides(pointsScore(0), pointsScore(0)))).toEqual(equal);
      expect(said(oneSideWithoutScore)).toEqual(missing);
      expect(said(noScore)).toEqual(missing);
    },
  );

  it("keeps the focus on the button when a first score arrives", () => {
    const { rerender } = renderWithMessages(block({ participants: noScore }));
    addButton()?.focus();

    rerender(block());

    expect(editButton()).toHaveFocus();
  });

  it("moves the focus from the button to the status when the person may no longer edit", () => {
    const { rerender } = renderWithMessages(block());
    editButton()?.focus();

    rerender(block({ canUpdate: false }));

    expect(screen.getByText("The status")).toHaveFocus();
  });

  it.each([
    ["Edit Score", "45", aWinner],
    ["Add Score", "Team Alpha vs Team Beta", noScore],
  ])(
    "%s opens the form in place of %s, and Cancel brings both back with the focus on the button",
    async (name, shown, participants) => {
      openForm({ participants });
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

    rerender(block({ revision: 1, participants: teamSides(pointsScore(47), pointsScore(40)) }));
    expect(screen.getByLabelText("Team Alpha")).toHaveValue(51);

    const [, beta] = aWinner.edges;
    const gamma = { node: mockTeam({ id: "12", name: "Team Gamma" }) };
    rerender(block({ revision: 2, participants: { edges: [beta, gamma] } }));
    expect(screen.getByLabelText("Team Beta")).toHaveValue(38);
    expect(screen.getByLabelText("Team Gamma")).toHaveValue(0);
  });

  it("opens a score of sets with the focus in its first set", async () => {
    openForm({ ...tennisDoubles, participants: noScore });

    await waitFor(() =>
      expect(screen.getByRole("spinbutton", { name: "Team Alpha, Set 1" })).toHaveFocus(),
    );
  });

  it("opens the sets of a score with the focus in the last one", async () => {
    openForm({
      sportType: "VOLLEYBALL",
      metadata: {
        __typename: "VolleyballGameMetadata",
        volleyballFormat: "INDOOR",
        volleyballBestOf: 5,
        pointsPerSet: null,
        pointsPerFinalSet: null,
        winByTwo: null,
      },
      participants: equalTotals,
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
