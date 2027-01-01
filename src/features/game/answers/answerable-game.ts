import { GameAnswer, GameStatus } from "@/graphql/enums.generated";
import { useNowByMinute } from "@/hooks/use-now-by-minute";
import type { AnswerableGameFragment } from "./answerable-game.generated";

type PlannedGame = Pick<AnswerableGameFragment, "gameStatus" | "startDate">;

export function isComing({ gameStatus, startDate }: PlannedGame, now: Date): boolean {
  return gameStatus === GameStatus.SCHEDULED && Date.parse(startDate) > now.getTime();
}

export function useIsComing(game: PlannedGame): boolean {
  return isComing(game, useNowByMinute());
}

export function isFull({ places, answers }: AnswerableGameFragment): boolean {
  return places !== null && answers.count.in >= places;
}

export function isOnWaitingList(game: AnswerableGameFragment): boolean {
  return game.viewerAthlete?.answer === GameAnswer.WAITING && isFull(game);
}

export function isLeagueGame({ kind }: Pick<AnswerableGameFragment, "kind">): boolean {
  return kind !== null;
}

export function isAsked({ viewerAthlete, group }: AnswerableGameFragment): boolean {
  return viewerAthlete !== null || group !== null;
}

export function unansweredInviter({ viewerAthlete }: Pick<AnswerableGameFragment, "viewerAthlete">) {
  return viewerAthlete?.answer === null ? viewerAthlete.invitedBy : null;
}
