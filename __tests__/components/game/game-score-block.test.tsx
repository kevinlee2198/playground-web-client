import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      "game.scoreboard.noParticipants": "Add participants to track scores",
      "game.scoreboard.edit": "Edit Score",
      "game.scoreboard.noScoreRecorded": "No score recorded",
      "profile.games.vs": "vs",
    };
    return map[key] ?? key;
  },
}));

vi.mock("@/components/game/live/game-detail-client", () => ({
  useGameLiveContext: () => null,
}));

vi.mock("@/components/game/score/game-score", () => ({
  GameScore: ({
    size,
    statusPill,
  }: {
    size?: string;
    statusPill?: ReactNode;
  }) => (
    <div data-testid="game-score" data-size={size}>
      {statusPill}
    </div>
  ),
}));

vi.mock("@/components/game/score/participant-utils", () => ({
  getParticipantName: (
    p: { __typename: string; name?: string | null },
    fallback: string,
  ) =>
    p.__typename === "TeamInstance" ? (p.name ?? fallback) : "User Name",
}));

vi.mock("@/components/game/scoreboard/basketball-score-form", () => ({
  BasketballScoreForm: ({
    onSuccess,
    onCancel,
  }: {
    onSuccess: () => void;
    onCancel: () => void;
  }) => (
    <div data-testid="basketball-score-form">
      <input data-testid="form-input" />
      <button data-testid="save-btn" onClick={onSuccess}>
        Save
      </button>
      <button data-testid="cancel-btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}));

vi.mock("@/components/game/scoreboard/football-score-form", () => ({
  FootballScoreForm: ({
    onSuccess,
    onCancel,
  }: {
    onSuccess: () => void;
    onCancel: () => void;
  }) => (
    <div data-testid="football-score-form">
      <input data-testid="form-input" />
      <button data-testid="save-btn" onClick={onSuccess}>
        Save
      </button>
      <button data-testid="cancel-btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}));

vi.mock("@/components/game/scoreboard/tennis-score-form", () => ({
  TennisScoreForm: ({
    bestOf,
    onSuccess,
    onCancel,
  }: {
    bestOf: number;
    onSuccess: () => void;
    onCancel: () => void;
  }) => (
    <div data-testid="tennis-score-form" data-best-of={bestOf}>
      <input data-testid="form-input" />
      <button data-testid="save-btn" onClick={onSuccess}>
        Save
      </button>
      <button data-testid="cancel-btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}));

vi.mock("@/components/game/scoreboard/pickleball-score-form", () => ({
  PickleballScoreForm: ({ bestOf }: { bestOf: number }) => (
    <div data-testid="pickleball-score-form" data-best-of={bestOf}>
      <button>Add Game</button>
    </div>
  ),
}));

vi.mock("@/components/game/scoreboard/volleyball-score-form", () => ({
  VolleyballScoreForm: ({
    bestOf,
    onSuccess,
    onCancel,
  }: {
    bestOf: number;
    onSuccess: () => void;
    onCancel: () => void;
  }) => (
    <div data-testid="volleyball-score-form" data-best-of={bestOf}>
      <input data-testid="form-input" />
      <button data-testid="save-btn" onClick={onSuccess}>
        Save
      </button>
      <button data-testid="cancel-btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}));

import { GameScoreBlock } from "@/components/game/game-score-block";
import { GameRole, GameStatus, SportType } from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { ParticipantMetadataFragment } from "@/graphql/game.generated";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { gameViewerCan } from "../../helpers/game-viewer-can";

function makeGame(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return basketballGameDetail({
    viewerCan: gameViewerCan({ update: true }),
    ...overrides,
  });
}

function makeGameWithFewParticipants(): GameDetailFragment {
  return makeGame({
    participants: {
      edges: [
        {
          node: {
            __typename: "TeamInstance",
            id: "10",
            name: "Team Alpha",
            roster: [], guests: [],
            metadata: null,
          },
        },
      ],
    },
  });
}

function individualSides(
  metadataA: ParticipantMetadataFragment,
  metadataB: ParticipantMetadataFragment = metadataA,
): GameDetailFragment["participants"] {
  return {
    edges: [
      {
        node: {
          __typename: "IndividualParticipant",
          id: "20",
          participant: null,
          metadata: metadataA,
        },
      },
      {
        node: {
          __typename: "IndividualParticipant",
          id: "21",
          participant: null,
          metadata: metadataB,
        },
      },
    ],
  };
}

function tennisMetadata(savedSets: number): ParticipantMetadataFragment {
  return {
    __typename: "TennisParticipantMetadata",
    setsWon: 0,
    sets: Array.from({ length: savedSets }, () => ({
      gamesWon: 6,
      tiebreakPoints: null,
    })),
  };
}

function makeTennisGame(
  tennisBestOf: number,
  savedSetsA: number,
  savedSetsB: number = savedSetsA,
): GameDetailFragment {
  return makeGame({
    sportType: SportType.TENNIS,
    gameStatus: GameStatus.COMPLETE,
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: SportFormat.SINGLES,
      tennisBestOf,
      tiebreakFinalSet: true,
    },
    participants: individualSides(tennisMetadata(savedSetsA), tennisMetadata(savedSetsB)),
  });
}

function makePickleballGame(
  pickleballBestOf: number | null,
  savedGames: number,
): GameDetailFragment {
  return makeGame({
    sportType: SportType.PICKLEBALL,
    gameStatus: GameStatus.COMPLETE,
    metadata: {
      __typename: "PickleballGameMetadata",
      pickleballFormat: SportFormat.SINGLES,
      pickleballBestOf,
      pointsPerGame: null,
      winByTwo: null,
      scoringType: null,
    },
    participants: individualSides({
      __typename: "PickleballParticipantMetadata",
      gamesWon: 0,
      games: Array.from({ length: savedGames }, () => ({ pointsScored: 11 })),
    }),
  });
}

function makeVolleyballGame(
  volleyballBestOf: number | null,
  savedSets: number,
): GameDetailFragment {
  return makeGame({
    sportType: SportType.VOLLEYBALL,
    gameStatus: GameStatus.COMPLETE,
    metadata: {
      __typename: "VolleyballGameMetadata",
      volleyballFormat: SportFormat.INDOOR,
      volleyballBestOf,
      pointsPerSet: null,
      pointsPerFinalSet: null,
      winByTwo: null,
    },
    participants: individualSides({
      __typename: "VolleyballParticipantMetadata",
      setsWon: 0,
      sets: Array.from({ length: savedSets }, () => ({ pointsScored: 25 })),
    }),
  });
}

function openScoreForm(game: GameDetailFragment, formTestId: string): HTMLElement {
  render(<GameScoreBlock game={game} statusPill={<span>Final</span>} />);
  fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));
  return screen.getByTestId(formTestId);
}

describe("GameScoreBlock", () => {
  it("renders GameScore with size='lg' when game has >=2 participants with scores", () => {
    render(
      <GameScoreBlock
        game={makeGame()}
        statusPill={<span data-testid="status-pill">Live</span>}
      />,
    );

    const gameScore = screen.getByTestId("game-score");
    expect(gameScore).toBeInTheDocument();
    expect(gameScore).toHaveAttribute("data-size", "lg");
    expect(screen.getByTestId("status-pill")).toBeInTheDocument();
  });

  it('shows "Add participants to track scores" when <2 participants', () => {
    render(
      <GameScoreBlock
        game={makeGameWithFewParticipants()}
        statusPill={<span>Live</span>}
      />,
    );

    expect(
      screen.getByText("Add participants to track scores"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("game-score")).not.toBeInTheDocument();
  });

  it("shows the edit-score button from viewerCan.update", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          viewerGameRole: null,
          viewerCan: gameViewerCan({ update: true }),
          gameStatus: GameStatus.IN_PROGRESS,
        })}
        statusPill={<span>Live</span>}
      />,
    );

    expect(screen.getByRole("button", { name: "Edit Score" })).toBeInTheDocument();
  });

  it("shows the edit-score button on a COMPLETE game", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          viewerCan: gameViewerCan({ update: true }),
          gameStatus: GameStatus.COMPLETE,
        })}
        statusPill={<span>Final</span>}
      />,
    );

    expect(screen.getByRole("button", { name: "Edit Score" })).toBeInTheDocument();
  });

  it("hides it when update is false", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          viewerGameRole: GameRole.OWNER,
          viewerCan: gameViewerCan({ update: false }),
          gameStatus: GameStatus.IN_PROGRESS,
        })}
        statusPill={<span>Live</span>}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Edit Score" }),
    ).not.toBeInTheDocument();
  });

  it("does NOT show edit button when game is SCHEDULED", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          viewerGameRole: GameRole.OWNER,
          gameStatus: GameStatus.SCHEDULED,
        })}
        statusPill={<span>Upcoming</span>}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Edit Score" }),
    ).not.toBeInTheDocument();
  });

  it("toggles to score form when edit pencil is clicked (basketball)", () => {
    render(
      <GameScoreBlock
        game={makeGame({ sportType: SportType.BASKETBALL })}
        statusPill={<span>Live</span>}
      />,
    );

    expect(screen.getByTestId("game-score")).toBeInTheDocument();
    expect(
      screen.queryByTestId("basketball-score-form"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));

    expect(screen.getByTestId("basketball-score-form")).toBeInTheDocument();
    expect(screen.queryByTestId("game-score")).not.toBeInTheDocument();
  });

  it("toggles to football score form when edit pencil is clicked", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          sportType: SportType.FOOTBALL,
          metadata: {
            __typename: "FootballGameMetadata",
            footballFormat: SportFormat.FLAG_FOOTBALL,
            periods: 4,
          },
        })}
        statusPill={<span>Live</span>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));

    expect(screen.getByTestId("football-score-form")).toBeInTheDocument();
  });

  it("toggles to tennis score form when edit pencil is clicked", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          sportType: SportType.TENNIS,
          metadata: {
            __typename: "TennisGameMetadata",
            tennisFormat: SportFormat.SINGLES,
            tennisBestOf: 3,
            tiebreakFinalSet: true,
          },
        })}
        statusPill={<span>Live</span>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));

    expect(screen.getByTestId("tennis-score-form")).toBeInTheDocument();
  });

  it("exits editing mode and restores pencil button on save", () => {
    render(
      <GameScoreBlock
        game={makeGame()}
        statusPill={<span>Live</span>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));
    fireEvent.click(screen.getByTestId("save-btn"));

    expect(
      screen.getByRole("button", { name: "Edit Score" }),
    ).toBeInTheDocument();
  });

  it("exits editing mode and restores pencil button on cancel", () => {
    render(
      <GameScoreBlock
        game={makeGame()}
        statusPill={<span>Live</span>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));
    fireEvent.click(screen.getByTestId("cancel-btn"));

    expect(
      screen.getByRole("button", { name: "Edit Score" }),
    ).toBeInTheDocument();
  });

  it("applies aria-live='polite' and aria-atomic={true} when game is live", () => {
    const { container } = render(
      <GameScoreBlock
        game={makeGame({ gameStatus: GameStatus.IN_PROGRESS })}
        statusPill={<span>Live</span>}
      />,
    );

    const liveRegion = container.querySelector("[aria-live='polite']");
    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toHaveAttribute("aria-atomic", "true");
  });

  it("does NOT apply aria-live when game is not live", () => {
    const { container } = render(
      <GameScoreBlock
        game={makeGame({ gameStatus: GameStatus.COMPLETE })}
        statusPill={<span>Final</span>}
      />,
    );

    const liveRegion = container.querySelector("[aria-live='polite']");
    expect(liveRegion).not.toBeInTheDocument();
  });

  it("toggles to volleyball score form when edit pencil is clicked", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          sportType: SportType.VOLLEYBALL,
          metadata: {
            __typename: "VolleyballGameMetadata",
            volleyballFormat: SportFormat.INDOOR,
            volleyballBestOf: 5,
            pointsPerSet: 25,
            pointsPerFinalSet: 15,
            winByTwo: true,
          },
          participants: {
            edges: [
              {
                node: {
                  __typename: "TeamInstance",
                  id: "10",
                  name: "Team Alpha",
                  roster: [], guests: [],
                  metadata: {
                    __typename: "VolleyballParticipantMetadata",
                    setsWon: 2,
                    sets: [{ pointsScored: 25 }, { pointsScored: 25 }],
                  },
                },
              },
              {
                node: {
                  __typename: "TeamInstance",
                  id: "11",
                  name: "Team Beta",
                  roster: [], guests: [],
                  metadata: {
                    __typename: "VolleyballParticipantMetadata",
                    setsWon: 1,
                    sets: [{ pointsScored: 20 }, { pointsScored: 18 }],
                  },
                },
              },
            ],
          },
        })}
        statusPill={<span>Live</span>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit Score" }));

    expect(screen.getByTestId("volleyball-score-form")).toBeInTheDocument();
  });

  it("shows the matchup and No score recorded, without a score", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          scoreRecorded: false,
          viewerCan: gameViewerCan({ update: true }),
        })}
        statusPill={<span>Final</span>}
      />,
    );

    expect(screen.getByText("Team Alpha vs Team Beta")).toHaveClass(
      "max-w-full",
      "wrap-anywhere",
    );
    expect(screen.getByText("No score recorded")).toBeInTheDocument();
    expect(screen.getByText("Final")).toBeInTheDocument();
    expect(screen.queryByTestId("game-score")).not.toBeInTheDocument();
  });

  it("lets someone who may update the game add the missing score", () => {
    const game = makeGame({ gameStatus: GameStatus.COMPLETE, scoreRecorded: false });

    expect(openScoreForm(game, "basketball-score-form")).toBeInTheDocument();
  });

  it("focuses the first button of a score form that has no input yet", async () => {
    openScoreForm(makePickleballGame(3, 0), "pickleball-score-form");

    await waitFor(() => expect(screen.getByRole("button", { name: "Add Game" })).toHaveFocus());
  });

  it("offers no edit button for a missing score to someone who may not update the game", () => {
    render(
      <GameScoreBlock
        game={makeGame({
          gameStatus: GameStatus.COMPLETE,
          scoreRecorded: false,
          viewerCan: gameViewerCan(),
        })}
        statusPill={<span>Final</span>}
      />,
    );

    expect(screen.queryByRole("button", { name: "Edit Score" })).not.toBeInTheDocument();
  });

  it("opens the tennis form with best of 3 when the stored best-of reads back as 0", () => {
    expect(openScoreForm(makeTennisGame(0, 2), "tennis-score-form")).toHaveAttribute(
      "data-best-of",
      "3",
    );
  });

  it("bounds the tennis form by the saved sets when there are more than best-of", () => {
    expect(openScoreForm(makeTennisGame(3, 4), "tennis-score-form")).toHaveAttribute(
      "data-best-of",
      "4",
    );
  });

  it.each([
    [2, 5],
    [5, 2],
  ])(
    "bounds the tennis form by the side with more saved sets (%i and %i)",
    (savedSetsA, savedSetsB) => {
      expect(
        openScoreForm(makeTennisGame(3, savedSetsA, savedSetsB), "tennis-score-form"),
      ).toHaveAttribute("data-best-of", "5");
    },
  );

  it("keeps a tennis best-of of 5", () => {
    expect(openScoreForm(makeTennisGame(5, 2), "tennis-score-form")).toHaveAttribute(
      "data-best-of",
      "5",
    );
  });

  it("opens the pickleball form with best of 3 when best-of is 0", () => {
    expect(
      openScoreForm(makePickleballGame(0, 2), "pickleball-score-form"),
    ).toHaveAttribute("data-best-of", "3");
  });

  it("opens the pickleball form with best of 3 when best-of is null", () => {
    expect(
      openScoreForm(makePickleballGame(null, 2), "pickleball-score-form"),
    ).toHaveAttribute("data-best-of", "3");
  });

  it("bounds the pickleball form by five saved games when best-of is 3", () => {
    expect(
      openScoreForm(makePickleballGame(3, 5), "pickleball-score-form"),
    ).toHaveAttribute("data-best-of", "5");
  });

  it("bounds the volleyball form by five saved sets when best-of is 3", () => {
    expect(
      openScoreForm(makeVolleyballGame(3, 5), "volleyball-score-form"),
    ).toHaveAttribute("data-best-of", "5");
  });

  it("opens the volleyball form with best of 5 when best-of is null", () => {
    expect(
      openScoreForm(makeVolleyballGame(null, 2), "volleyball-score-form"),
    ).toHaveAttribute("data-best-of", "5");
  });
});
