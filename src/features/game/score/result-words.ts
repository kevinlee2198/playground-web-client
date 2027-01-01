import { GameResultState, type GameStatus } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import type { GameResultFragment } from "./game-result.generated";

interface GameWithResult extends GameResultFragment {
  gameStatus: GameStatus;
  sides: { id: string; score: object | null }[];
}

export function statusWords(
  { gameStatus, result, sides }: GameWithResult,
  t: Translator,
): { word: string; spoken: string | undefined } {
  switch (result?.state) {
    case GameResultState.FORFEIT:
      return { word: t("game.result.forfeit"), spoken: undefined };
    case GameResultState.NOT_CONFIRMED: {
      const isScored = sides.every(({ score }) => score !== null);
      return {
        word: t(isScored ? "game.result.notConfirmed" : "game.result.noScoreYet"),
        spoken: undefined,
      };
    }
    default:
      return {
        word: t(`game.status.${gameStatus}`),
        spoken: t(`game.statusAriaLabel.${gameStatus}`) || undefined,
      };
  }
}

export function resultSentence(
  result: GameResultFragment["result"],
  winner: string | null,
  t: Translator,
): string | null {
  if (result?.state === GameResultState.FORFEIT) {
    return winner ? t("game.result.wins", { team: winner }) : t("game.result.bothLose");
  }
  return result?.isStated && winner ? t("game.result.wonNotCounted", { name: winner }) : null;
}

export function isForfeit({ result }: Pick<GameResultFragment, "result">): boolean {
  return result?.state === GameResultState.FORFEIT;
}

export function hasSettledLeagueResult({
  kind,
  result,
}: Pick<GameResultFragment, "result"> & { kind: string | null }): boolean {
  return kind !== null && result !== null && result.state !== GameResultState.NOT_CONFIRMED;
}

export type ScoreOutcome = "a" | "b" | "tie" | null;

export function scoreOutcome({ result, winnerSide, sides }: GameWithResult): ScoreOutcome {
  if (!result) return null;
  if (!winnerSide) return "tie";
  return winnerSide.id === sides[0].id ? "a" : "b";
}
