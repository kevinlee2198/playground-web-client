import { isLeagueGame } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameResultState, type GameStatus } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import type { GameResultFragment } from "./game-result.generated";

interface GameWithResult extends Pick<GameResultFragment, "result" | "winnerSide"> {
  gameStatus: GameStatus;
  sides: { id: string; score: object | null }[];
}

export function isScored({ sides }: { sides: { score: object | null }[] }): boolean {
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

function isSettled({ result }: Pick<GameResultFragment, "result">): boolean {
  return result !== null && result.state !== GameResultState.NOT_CONFIRMED;
}

type GameOfAnyKind = Pick<GameDetailFragment, "kind" | "result">;

export function hasSettledLeagueResult(game: GameOfAnyKind): boolean {
  return isLeagueGame(game) && isSettled(game);
}

export function notSavedSentence(game: GameOfAnyKind, t: Translator): string {
  return t(
    hasSettledLeagueResult(game)
      ? "game.live.resultFinalWhileEditing"
      : "common.outcomes.refused",
  );
}

export type ScoreOutcome = "a" | "b" | "tie" | null;

export function scoreOutcome(game: GameWithResult): ScoreOutcome {
  const { winnerSide, sides } = game;
  if (!isSettled(game)) return null;
  if (!winnerSide) return "tie";
  return winnerSide.id === sides[0].id ? "a" : "b";
}
