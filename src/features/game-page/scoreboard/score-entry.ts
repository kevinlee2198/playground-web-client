import { isLeagueGame } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameResultState, GameStatus } from "@/graphql/enums.generated";
import { isKnownSport, type SportScoreSettings, SportTypeConfig } from "@/lib/constants";

export function canEnterScore(game: GameDetailFragment): boolean {
  return (
    (game.canEnterResult || game.canReportResult) &&
    game.sides.length === 2 &&
    isKnownSport(game.sportType)
  );
}

export function isSentAsTotals(game: GameDetailFragment): boolean {
  return !game.canEnterResult;
}

export function draftSettings(game: GameDetailFragment): SportScoreSettings {
  return isSentAsTotals(game) ? { kind: "points" } : SportTypeConfig[game.sportType].score;
}

export function isObjecting(game: GameDetailFragment): boolean {
  return game.canDisputeResult && !game.canSettleResult;
}

export function scoreButtonText(game: GameDetailFragment) {
  if (isObjecting(game)) return "game.result.notRight";

  const { gameStatus, result, sides } = game;
  const isMissing = sides.some(({ score }) => score === null) && !result?.isStated;
  const isNotSent =
    isSentAsTotals(game) && result?.state !== GameResultState.FINAL && !result?.waiting;
  const isNew = isMissing || isNotSent;
  const isScore =
    gameStatus === GameStatus.IN_PROGRESS ||
    (gameStatus === GameStatus.COMPLETE && isLeagueGame(game));

  if (isScore) return isNew ? "game.scoreboard.enterScore" : "game.scoreboard.changeScore";
  return isNew ? "game.scoreboard.enterResult" : "game.scoreboard.changeResult";
}
