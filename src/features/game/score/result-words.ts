import { isLeagueGame } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameResultState, type GameStatus } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import type { GameResultFragment } from "./game-result.generated";

interface GameWithResult extends Pick<GameResultFragment, "result" | "winnerSide"> {
  gameStatus: GameStatus;
  sides: { id: string; score: object | null }[];
}

export function isScored({ sides }: Pick<GameWithResult, "sides">): boolean {
  return sides.every(({ score }) => score !== null);
}

export function statusWords(
  game: GameWithResult,
  t: Translator,
): { word: string; spoken?: string } {
  const { gameStatus, result } = game;
  switch (result?.state) {
    case GameResultState.FORFEIT:
      return { word: t("game.result.forfeit") };
    case GameResultState.NOT_CONFIRMED:
      return { word: t(isScored(game) ? "game.result.notConfirmed" : "game.result.noScoreYet") };
    default:
      return {
        word: t(`game.status.${gameStatus}`),
        spoken: t(`game.statusAriaLabel.${gameStatus}`) || undefined,
      };
  }
}

export function resultSentence(
  { result, participationType }: Pick<GameResultFragment, "result" | "participationType">,
  winner: string | null,
  t: Translator,
): string | null {
  if (result?.state === GameResultState.FORFEIT) {
    return winner
      ? t("game.result.wins", { name: winner, participationType })
      : t("game.result.bothLose");
  }
  return result?.isStated && winner ? t("game.result.wonNotCounted", { name: winner }) : null;
}

export function isForfeit({ result }: Pick<GameResultFragment, "result">): boolean {
  return result?.state === GameResultState.FORFEIT;
}

export function hasSettledLeagueResult(
  game: Pick<GameDetailFragment, "kind" | "result">,
): boolean {
  const { result } = game;
  return isLeagueGame(game) && result !== null && result.state !== GameResultState.NOT_CONFIRMED;
}

export type ScoreOutcome = "a" | "b" | "tie" | null;

export function scoreOutcome({ result, winnerSide, sides }: GameWithResult): ScoreOutcome {
  if (!result || result.state === GameResultState.NOT_CONFIRMED) return null;
  if (!winnerSide) return "tie";
  return winnerSide.id === sides[0].id ? "a" : "b";
}
