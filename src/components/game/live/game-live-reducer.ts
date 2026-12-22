import type { StatsRows } from "@/components/game/game-stats";
import type { GameLiveFragment } from "@/graphql/game.generated";
import type { GameEvent } from "@/hooks/use-game-subscription";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import { isUserRef } from "@/lib/types/game";
import type { UserStatsRow } from "@/lib/types/stats/base";
import type { GameDetailFragment } from "./game-detail-client.generated";

type BasketballStats = StatsRows<BasketballStatsRowFragment>;

export interface LiveGameState {
  game: GameDetailFragment;
  basketballStats: BasketballStats;
  isConnected: boolean;
}

export type LiveGameAction =
  | { type: "GAME_EVENT"; event: GameEvent }
  | { type: "CONNECTION_LOST" }
  | { type: "RECONNECTED" }
  | { type: "SYNC_FROM_SERVER"; game: GameDetailFragment; basketballStats: BasketballStats };

export function createInitialState(
  game: GameDetailFragment,
  basketballStats: BasketballStats
): LiveGameState {
  return {
    game,
    basketballStats,
    isConnected: true,
  };
}

function withLiveGame(
  game: GameDetailFragment,
  live: GameLiveFragment | null
): GameDetailFragment {
  if (!live) return game;

  return {
    ...game,
    ...live,
    id: live.id ?? game.id,
    gameStatus: live.gameStatus ?? game.gameStatus,
    visibility: live.visibility ?? game.visibility,
    viewerCan: live.viewerCan ?? game.viewerCan,
    scoreRecorded: live.scoreRecorded ?? game.scoreRecorded,
    metadata: live.metadata ?? game.metadata,
    participants: live.participants ?? game.participants,
  };
}

export function gameLiveReducer(
  state: LiveGameState,
  action: LiveGameAction
): LiveGameState {
  switch (action.type) {
    case "GAME_EVENT": {
      const { event } = action;

      const game = withLiveGame(state.game, event.game);

      if (
        event.__typename === "BasketballStatsSavedEvent" &&
        state.basketballStats
      ) {
        const incoming = (event.basketballStats ?? []).filter(
          (bs): bs is UserStatsRow<BasketballStatsRowFragment> =>
            bs !== null && isUserRef(bs.user),
        );
        const incomingByUserId = new Map(incoming.map((bs) => [bs.user.id, bs]));

        const updated = state.basketballStats.map((entry) => {
          const replacement = isUserRef(entry.node.user)
            ? incomingByUserId.get(entry.node.user.id)
            : undefined;
          return replacement ? { node: replacement } : entry;
        });

        const existingUserIds = new Set(
          state.basketballStats.flatMap((entry) =>
            isUserRef(entry.node.user) ? [entry.node.user.id] : []
          )
        );
        const appended = incoming
          .filter((bs) => !existingUserIds.has(bs.user.id))
          .map((bs) => ({ node: bs }));

        return {
          ...state,
          game,
          basketballStats: [...updated, ...appended],
        };
      }

      return { ...state, game };
    }

    case "CONNECTION_LOST":
      return { ...state, isConnected: false };

    case "RECONNECTED":
      return { ...state, isConnected: true };

    case "SYNC_FROM_SERVER":
      return {
        ...state,
        game: action.game,
        basketballStats: action.basketballStats,
        isConnected: true,
      };
  }
}
