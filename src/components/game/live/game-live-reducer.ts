import type { KnownGameEvent } from "@/lib/types/game-event";
import {
  isUserRef,
  type GameDetail,
  type GameUser,
  type UserRef,
} from "@/lib/types/game";
import type { BasketballStatsNode } from "@/lib/types/stats/basketball";

export interface LiveGameState {
  game: GameDetail;
  basketballStats: { node: BasketballStatsNode<GameUser> }[];
  isConnected: boolean;
}

export type LiveGameAction =
  | { type: "GAME_EVENT"; event: KnownGameEvent }
  | { type: "CONNECTION_LOST" }
  | { type: "RECONNECTED" }
  | { type: "SYNC_FROM_SERVER"; game: GameDetail; basketballStats: { node: BasketballStatsNode<GameUser> }[] };

export function createInitialState(
  game: GameDetail,
  basketballStats: { node: BasketballStatsNode<GameUser> }[]
): LiveGameState {
  return {
    game,
    basketballStats,
    isConnected: true,
  };
}

export function gameLiveReducer(
  state: LiveGameState,
  action: LiveGameAction
): LiveGameState {
  switch (action.type) {
    case "GAME_EVENT": {
      const { event } = action;

      const mergedGame: GameDetail = {
        ...state.game,
        gameStatus: event.game.gameStatus,
        viewerGameRole: event.game.viewerGameRole,
        viewerCan: event.game.viewerCan,
        visibility: event.game.visibility,
        scoreRecorded: event.game.scoreRecorded,
        shareToken: event.game.shareToken,
        participants: {
          ...state.game.participants,
          edges: event.game.participants.edges,
        },
        metadata: event.game.metadata,
      };

      if (event.__typename === "BasketballStatsSavedEvent") {
        const incoming = event.basketballStats.filter(
          (bs): bs is BasketballStatsNode<GameUser> & { user: UserRef } =>
            isUserRef(bs.user)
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
          game: mergedGame,
          basketballStats: [...updated, ...appended],
        };
      }

      return { ...state, game: mergedGame };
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
