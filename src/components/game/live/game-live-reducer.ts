import type { GameLiveFragment } from "@/graphql/game.generated";
import type { GameEvent } from "@/hooks/use-game-subscription";
import type { GameStatsSnapshot } from "@/lib/stats/categories";
import { isUserStatsRow } from "@/lib/types/stats/base";
import type { GameDetailFragment } from "./game-detail-client.generated";

export interface LiveGameState {
  game: GameDetailFragment;
  stats: GameStatsSnapshot;
  isConnected: boolean;
}

export type LiveGameAction =
  | { type: "GAME_EVENT"; event: GameEvent }
  | { type: "CONNECTION_LOST" }
  | { type: "RECONNECTED" }
  | { type: "SYNC_FROM_SERVER"; game: GameDetailFragment; stats: GameStatsSnapshot };

export function createInitialState(
  game: GameDetailFragment,
  stats: GameStatsSnapshot
): LiveGameState {
  return {
    game,
    stats,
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
        state.stats.BASKETBALL
      ) {
        const incoming = new Map(
          (event.basketballStats ?? [])
            .filter((row) => row !== null)
            .filter(isUserStatsRow)
            .map((row) => [row.user.id, row]),
        );
        const updated = state.stats.BASKETBALL.map((row) => {
          const replacement = incoming.get(row.user.id);
          incoming.delete(row.user.id);
          return replacement ?? row;
        });

        return {
          ...state,
          game,
          stats: { ...state.stats, BASKETBALL: [...updated, ...incoming.values()] },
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
        stats: action.stats,
        isConnected: true,
      };
  }
}
