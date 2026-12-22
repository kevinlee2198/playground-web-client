import { describe, expect, it } from "vitest";
import {
  createInitialState,
  gameLiveReducer,
  type LiveGameState,
} from "@/components/game/live/game-live-reducer";
import {
  GameRole,
  GameStatus,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { GameLiveFragment, GameParticipantFragment, GameParticipant_TeamInstance_Fragment } from "@/graphql/game.generated";
import type { GameEvent } from "@/hooks/use-game-subscription";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import type { HiddenUser } from "@/lib/types/game";
import { gameViewerCan } from "../../../helpers/game-viewer-can";
import { plannedGameFields } from "../../../helpers/planned-game-fields";

type EventOf<TName extends GameEvent["__typename"]> = Extract<
  GameEvent,
  { __typename: TName }
>;

const hiddenUser: HiddenUser = { __typename: "HiddenUser" };

function makeEventGame(overrides: Partial<GameLiveFragment> = {}): GameLiveFragment {
  return {
    id: "1",
    gameStatus: GameStatus.SCHEDULED,
    viewerGameRole: null,
    visibility: GameVisibility.PUBLIC,
    viewerCan: gameViewerCan(),
    participants: { edges: [] },
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: null,
    },
    ...plannedGameFields,
    ...overrides,
  };
}

function makeGameDetail(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  return {
    id: "1",
    description: "Test game",
    startDate: "2026-03-16T10:00:00Z",
    endDate: null,
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: null,
    },
    gameStatus: GameStatus.SCHEDULED,
    viewerGameRole: null,
    visibility: GameVisibility.PUBLIC,
    viewerCan: gameViewerCan(),
    viewerInvitation: null,
    statEntryMode: StatEntryMode.OPEN,
    location: null,
    participants: { edges: [] },
    ...plannedGameFields,
    ...overrides,
  };
}

function makeTeamParticipant(id: string, score: number): { node: GameParticipantFragment } {
  const node: GameParticipant_TeamInstance_Fragment = {
    __typename: "TeamInstance",
    id,
    name: `Team ${id}`,
    roster: [],
    guests: [],
    metadata: {
      __typename: "BasketballParticipantMetadata",
      score,
    },
  };
  return { node };
}

function makeStats(userId: string, points: number): BasketballStatsRowFragment {
  return {
    id: userId,
    version: 0,
    user: {
      __typename: "User",
      id: userId,
      displayName: `User ${userId}`,
      username: `user${userId}`,
      profilePicture: null,
    },
    points,
    assists: null,
    totalRebounds: null,
    offensiveRebounds: null,
    defensiveRebounds: null,
    steals: null,
    blocks: null,
    turnovers: null,
    personalFouls: null,
    fieldGoalsMade: null,
    fieldGoalsAttempted: null,
    fieldGoalPercentage: null,
    threePointersMade: null,
    threePointersAttempted: null,
    threePointerPercentage: null,
    twoPointersMade: null,
    twoPointersAttempted: null,
    twoPointerPercentage: null,
    freeThrowsMade: null,
    freeThrowsAttempted: null,
    freeThrowPercentage: null,
  };
}

describe("createInitialState", () => {
  it("creates state with the given game, basketballStats, and isConnected: true", () => {
    const game = makeGameDetail();
    const basketballStats = [{ node: makeStats("1", 10) }];

    const state = createInitialState(game, basketballStats);

    expect(state.game).toBe(game);
    expect(state.basketballStats).toBe(basketballStats);
    expect(state.isConnected).toBe(true);
  });
});

describe("gameLiveReducer", () => {
  describe("GAME_EVENT — status events", () => {
    it("merges gameStatus from GameStartedEvent while preserving unrelated fields", () => {
      const game = makeGameDetail({
        description: "My special game",
        startDate: "2026-03-16T10:00:00Z",
        location: null,
      });
      const initialState = createInitialState(game, []);

      const event: EventOf<"GameStartedEvent"> = {
        __typename: "GameStartedEvent",
        game: makeEventGame({ gameStatus: GameStatus.IN_PROGRESS }),
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.game.gameStatus).toBe(GameStatus.IN_PROGRESS);
      expect(nextState.game.description).toBe("My special game");
      expect(nextState.game.startDate).toBe("2026-03-16T10:00:00Z");
      expect(nextState.game.location).toBeNull();
    });
  });

  describe("GAME_EVENT — score update", () => {
    it("reflects updated participant scores from GameScoreUpdatedEvent", () => {
      const game = makeGameDetail({
        participants: {
          edges: [makeTeamParticipant("10", 0), makeTeamParticipant("20", 0)],
        },
      });
      const initialState = createInitialState(game, []);

      const updatedEdges = [
        makeTeamParticipant("10", 15),
        makeTeamParticipant("20", 12),
      ];
      const event: EventOf<"GameScoreUpdatedEvent"> = {
        __typename: "GameScoreUpdatedEvent",
        game: makeEventGame({
          participants: { edges: updatedEdges },
        }),
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      const edges = nextState.game.participants.edges;
      expect(edges).toHaveLength(2);

      const team10 = edges.find((e) => e.node.id === "10")!;
      const team20 = edges.find((e) => e.node.id === "20")!;

      expect(
        (team10.node.metadata as { score: number }).score
      ).toBe(15);
      expect(
        (team20.node.metadata as { score: number }).score
      ).toBe(12);
    });

    it("GAME_EVENT merges scoreRecorded and shareToken from the event's game", () => {
      const initialState = createInitialState(
        makeGameDetail({ scoreRecorded: false, shareToken: "AbCdEfGhIjKlMnOpQrStUv" }),
        [],
      );
      const edges = [makeTeamParticipant("10", 15), makeTeamParticipant("20", 12)];
      const event: EventOf<"GameScoreUpdatedEvent"> = {
        __typename: "GameScoreUpdatedEvent",
        game: makeEventGame({
          scoreRecorded: true,
          shareToken: null,
          participants: { edges },
        }),
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.game.scoreRecorded).toBe(true);
      expect(nextState.game.shareToken).toBeNull();
    });
  });

  describe("GAME_EVENT — participant added", () => {
    it("reflects the new participant list from GameParticipantAddedEvent", () => {
      const game = makeGameDetail({
        participants: {
          edges: [makeTeamParticipant("10", 0)],
        },
      });
      const initialState = createInitialState(game, []);

      const event: EventOf<"GameParticipantAddedEvent"> = {
        __typename: "GameParticipantAddedEvent",
        game: makeEventGame({
          participants: {
            edges: [makeTeamParticipant("10", 0), makeTeamParticipant("20", 0)],
          },
        }),
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.game.participants.edges).toHaveLength(2);
      expect(
        nextState.game.participants.edges.map((e) => e.node.id)
      ).toContain("20");
    });
  });

  describe("GAME_EVENT — participant removed", () => {
    it("reflects the reduced participant list from GameParticipantRemovedEvent", () => {
      const game = makeGameDetail({
        participants: {
          edges: [makeTeamParticipant("10", 0), makeTeamParticipant("20", 0)],
        },
      });
      const initialState = createInitialState(game, []);

      const event: EventOf<"GameParticipantRemovedEvent"> = {
        __typename: "GameParticipantRemovedEvent",
        game: makeEventGame({
          participants: {
            edges: [makeTeamParticipant("10", 0)],
          },
        }),
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.game.participants.edges).toHaveLength(1);
      expect(nextState.game.participants.edges[0].node.id).toBe("10");
    });
  });

  describe("GAME_EVENT — basketball stats saved", () => {
    it("upserts basketball stats: updates existing entry and appends new entry", () => {
      const existingStats = makeStats("1", 8);
      const initialState = createInitialState(makeGameDetail(), [
        { node: existingStats },
      ]);

      const updatedStats = makeStats("1", 20);
      const newStats = makeStats("2", 15);

      const event: EventOf<"BasketballStatsSavedEvent"> = {
        __typename: "BasketballStatsSavedEvent",
        game: makeEventGame(),
        basketballStats: [updatedStats, newStats],
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.basketballStats).toHaveLength(2);
      expect(nextState.basketballStats?.map((e) => e.node.points)).toEqual([20, 15]);
    });

    it("skips an incoming hidden stats row", () => {
      const initialState = createInitialState(makeGameDetail(), [
        { node: makeStats("1", 8) },
      ]);
      const hiddenRow: BasketballStatsRowFragment = {
        ...makeStats("3", 9),
        user: hiddenUser,
      };

      const event: EventOf<"BasketballStatsSavedEvent"> = {
        __typename: "BasketballStatsSavedEvent",
        game: makeEventGame(),
        basketballStats: [makeStats("1", 20), hiddenRow],
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.basketballStats?.map((e) => e.node.points)).toEqual([20]);
    });

    it("leaves an existing hidden stats row unreplaced and appends visible rows", () => {
      const existingHidden: BasketballStatsRowFragment = {
        ...makeStats("4", 4),
        user: hiddenUser,
      };
      const incomingHidden: BasketballStatsRowFragment = {
        ...makeStats("5", 9),
        user: hiddenUser,
      };
      const initialState = createInitialState(makeGameDetail(), [
        { node: existingHidden },
      ]);

      const event: EventOf<"BasketballStatsSavedEvent"> = {
        __typename: "BasketballStatsSavedEvent",
        game: makeEventGame(),
        basketballStats: [incomingHidden, makeStats("1", 20)],
      };

      const nextState = gameLiveReducer(initialState, {
        type: "GAME_EVENT",
        event,
      });

      expect(nextState.basketballStats?.map((e) => e.node.points)).toEqual([4, 20]);
    });
  });

  describe("CONNECTION_LOST", () => {
    it("sets isConnected to false while leaving game unchanged", () => {
      const game = makeGameDetail();
      const initialState = createInitialState(game, []);

      const nextState = gameLiveReducer(initialState, {
        type: "CONNECTION_LOST",
      });

      expect(nextState.isConnected).toBe(false);
      expect(nextState.game).toBe(game);
    });
  });

  describe("RECONNECTED", () => {
    it("sets isConnected to true while leaving game unchanged", () => {
      const game = makeGameDetail();
      const initialState: LiveGameState = {
        ...createInitialState(game, []),
        isConnected: false,
      };

      const nextState = gameLiveReducer(initialState, { type: "RECONNECTED" });

      expect(nextState.isConnected).toBe(true);
      expect(nextState.game).toBe(game);
    });
  });

  describe("SYNC_FROM_SERVER", () => {
    it("replaces game and basketballStats fully and sets isConnected to true", () => {
      const originalGame = makeGameDetail({ description: "original" });
      const initialState: LiveGameState = {
        ...createInitialState(originalGame, [{ node: makeStats("1", 5) }]),
        isConnected: false,
      };

      const newGame = makeGameDetail({ description: "synced" });
      const newBasketballStats = [
        { node: makeStats("1", 20) },
        { node: makeStats("2", 18) },
      ];

      const nextState = gameLiveReducer(initialState, {
        type: "SYNC_FROM_SERVER",
        game: newGame,
        basketballStats: newBasketballStats,
      });

      expect(nextState.game).toBe(newGame);
      expect(nextState.basketballStats).toBe(newBasketballStats);
      expect(nextState.isConnected).toBe(true);
    });
  });
});

describe("viewerCan live updates", () => {
  const initial = () =>
    createInitialState(makeGameDetail({ viewerCan: gameViewerCan({ start: true }) }), []);

  it("replaces viewerCan wholesale from the event", () => {
    const flags = gameViewerCan({ end: true });
    const event: EventOf<"GameStartedEvent"> = {
      __typename: "GameStartedEvent",
      game: makeEventGame({ gameStatus: GameStatus.IN_PROGRESS, viewerCan: flags }),
    };
    const next = gameLiveReducer(initial(), { type: "GAME_EVENT", event });
    expect(next.game.viewerCan).toEqual(flags);
    expect(next.game.viewerCan.start).toBe(false);
  });

  it("applies GameCancelledEvent status and capabilities", () => {
    const event: EventOf<"GameCancelledEvent"> = {
      __typename: "GameCancelledEvent",
      game: makeEventGame({ gameStatus: GameStatus.CANCELLED, viewerCan: gameViewerCan() }),
    };
    const next = gameLiveReducer(initial(), { type: "GAME_EVENT", event });
    expect(next.game.gameStatus).toBe(GameStatus.CANCELLED);
    expect(next.game.viewerCan).toEqual(gameViewerCan());
  });

  it("applies GameResultChangedEvent capabilities", () => {
    const base = createInitialState(
      makeGameDetail({ viewerCan: gameViewerCan({ reportResult: true }) }),
      [],
    );
    const reported: EventOf<"GameResultChangedEvent"> = {
      __typename: "GameResultChangedEvent",
      game: makeEventGame({
        viewerCan: gameViewerCan({ confirmResult: true, disputeResult: true }),
      }),
    };
    const s1 = gameLiveReducer(base, { type: "GAME_EVENT", event: reported });
    expect(s1.game.gameStatus).toBe(GameStatus.SCHEDULED);
    expect(s1.game.viewerCan.confirmResult).toBe(true);
    expect(s1.game.viewerCan.disputeResult).toBe(true);

    const disputed: EventOf<"GameResultChangedEvent"> = {
      ...reported,
      game: makeEventGame({ viewerCan: gameViewerCan({ reportResult: true }) }),
    };
    const s2 = gameLiveReducer(s1, { type: "GAME_EVENT", event: disputed });
    expect(s2.game.viewerCan.confirmResult).toBe(false);
    expect(s2.game.viewerCan.disputeResult).toBe(false);
    expect(s2.game.viewerCan.reportResult).toBe(true);
  });

  it("applies the game of an event type it does not know", () => {
    const event = {
      __typename: "GameRelocatedEvent",
      game: makeEventGame({ gameStatus: GameStatus.IN_PROGRESS }),
    } as unknown as GameEvent;

    const next = gameLiveReducer(initial(), { type: "GAME_EVENT", event });

    expect(next.game.gameStatus).toBe(GameStatus.IN_PROGRESS);
  });
});

describe("events and reads that arrive with a part missing", () => {
  const initial = createInitialState(makeGameDetail(), [{ node: makeStats("1", 8) }]);

  function statsSaved(overrides: Record<string, unknown>): GameEvent {
    return {
      __typename: "BasketballStatsSavedEvent",
      game: makeEventGame({ gameStatus: GameStatus.IN_PROGRESS }),
      basketballStats: [makeStats("1", 20)],
      ...overrides,
    } as GameEvent;
  }

  it("keeps the game it has when an event's game is null", () => {
    const next = gameLiveReducer(initial, {
      type: "GAME_EVENT",
      event: statsSaved({ game: null }),
    });

    expect(next.game).toEqual(initial.game);
    expect(next.basketballStats?.map((e) => e.node.points)).toEqual([20]);
  });

  it("keeps the stats it has when an event's stats are null", () => {
    const next = gameLiveReducer(initial, {
      type: "GAME_EVENT",
      event: statsSaved({ basketballStats: null }),
    });

    expect(next.game.gameStatus).toBe(GameStatus.IN_PROGRESS);
    expect(next.basketballStats).toEqual(initial.basketballStats);
  });

  const live = makeGameDetail({
    gameStatus: GameStatus.IN_PROGRESS,
    visibility: GameVisibility.PRIVATE,
    viewerGameRole: GameRole.OWNER,
    shareToken: "AbCdEfGhIjKlMnOpQrStUv",
    viewerCan: gameViewerCan({ end: true }),
    participants: { edges: [makeTeamParticipant("10", 3)] },
  });

  function afterNull(part: keyof GameLiveFragment) {
    return gameLiveReducer(createInitialState(live, []), {
      type: "GAME_EVENT",
      event: statsSaved({ game: { ...makeEventGame(), [part]: null } }),
    }).game;
  }

  it.each([
    "id",
    "gameStatus",
    "visibility",
    "viewerCan",
    "metadata",
    "participants",
    "scoreRecorded",
  ] as const)("keeps the %s it has when it is null in the event's game", (part) => {
    expect(afterNull(part)[part]).toEqual(live[part]);
  });

  it.each(["viewerGameRole", "shareToken"] as const)(
    "takes a null %s from the event's game, where null has a meaning",
    (part) => {
      expect(afterNull(part)[part]).toBeNull();
    },
  );

  it("skips a stats row that is null", () => {
    const next = gameLiveReducer(initial, {
      type: "GAME_EVENT",
      event: statsSaved({ basketballStats: [null, makeStats("2", 15)] }),
    });

    expect(next.basketballStats?.map((e) => e.node.points)).toEqual([8, 15]);
  });

  it("does not present one saved row as the whole table when the stats were not loaded", () => {
    const next = gameLiveReducer(createInitialState(makeGameDetail(), null), {
      type: "GAME_EVENT",
      event: statsSaved({}),
    });

    expect(next.basketballStats).toBeNull();
    expect(next.game.gameStatus).toBe(GameStatus.IN_PROGRESS);
  });
});
