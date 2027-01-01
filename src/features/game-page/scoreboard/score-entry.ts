import { isLeagueGame } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { isScored } from "@/features/game/score/result-words";
import { GameResultState, GameStatus } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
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

export function scoreButton(
  game: GameDetailFragment,
  t: Translator,
): { text: string; isNew: boolean } {
  if (isObjecting(game)) return { text: t("game.result.notRight"), isNew: false };

  const { gameStatus, result } = game;
  const isMissing = !isScored(game) && !result?.isStated;
  const isNotSent =
    isSentAsTotals(game) && result?.state !== GameResultState.FINAL && !result?.waiting;
  const isNew = isMissing || isNotSent;
  const isScore =
    gameStatus === GameStatus.IN_PROGRESS ||
    (gameStatus === GameStatus.COMPLETE && isLeagueGame(game));

  if (isScore) {
    return { text: t(isNew ? "game.scoreboard.enterScore" : "game.scoreboard.changeScore"), isNew };
  }
  return { text: t(isNew ? "game.scoreboard.enterResult" : "game.scoreboard.changeResult"), isNew };
}
