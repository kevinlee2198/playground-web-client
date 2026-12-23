import type { GameLiveFragment } from "@/graphql/game.generated";
import type { GameDetailFragment } from "./game-detail-client.generated";

export interface LiveGameState {
  game: GameDetailFragment;
}

export type LiveGameAction =
  | { type: "GAME_EVENT"; game: GameLiveFragment }
  | { type: "SYNC_FROM_SERVER"; game: GameDetailFragment };

function withLiveGame(
  game: GameDetailFragment,
  live: GameLiveFragment
): GameDetailFragment {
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
  if (action.game.revision < state.game.revision) return state;

  switch (action.type) {
    case "GAME_EVENT":
      return { game: withLiveGame(state.game, action.game) };

    case "SYNC_FROM_SERVER":
      return { game: action.game };
  }
}
