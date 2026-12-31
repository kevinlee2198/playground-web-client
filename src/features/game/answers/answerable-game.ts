import { GameStatus } from "@/graphql/enums.generated";
import { useNow } from "next-intl";
import type { AnswerableGameFragment } from "./answerable-game.generated";

const ONE_MINUTE_MS = 60_000;

export function useNowByMinute(): Date {
  return useNow({ updateInterval: ONE_MINUTE_MS });
}

export function useIsComing({
  gameStatus,
  startDate,
}: Pick<AnswerableGameFragment, "gameStatus" | "startDate">): boolean {
  const now = useNowByMinute();
  return gameStatus === GameStatus.SCHEDULED && Date.parse(startDate) > now.getTime();
}

export function isFull({ places, answers }: AnswerableGameFragment): boolean {
  return places !== null && answers.count.in >= places;
}

export function isLeagueGame({ kind }: Pick<AnswerableGameFragment, "kind">): boolean {
  return kind !== null;
}

export function isAsked({ viewerAthlete, viewerInvitation, group }: AnswerableGameFragment): boolean {
  return viewerAthlete !== null || viewerInvitation !== null || group !== null;
}
