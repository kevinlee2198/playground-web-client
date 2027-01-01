import type { AnsweredGame } from "@/features/game/answers/answer-buttons";
import type { AnswerableGameFragment } from "@/features/game/answers/answerable-game.generated";
import { GameAnswer, GameStatus } from "@/graphql/enums.generated";
import { startInNewYork } from "../../tests/fixtures/mock-data/games";

type Answered = Partial<Omit<AnswerableGameFragment, "answers">> & {
  inCount?: number;
  notAnswered?: number | null;
  waitingCount?: number;
};

const HOUR_MS = 60 * 60 * 1000;

export const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR_MS).toISOString();

export function answerableGame({
  inCount = 0,
  notAnswered = null,
  waitingCount = 0,
  startDate = hoursFromNow(48),
  ...overrides
}: Answered = {}): AnsweredGame {
  return {
    id: "1",
    revision: 1,
    shareToken: null,
    gameStatus: GameStatus.SCHEDULED,
    ...startInNewYork(startDate),
    kind: null,
    places: null,
    group: null,
    viewerAthlete: null,
    answers: { count: { in: inCount, notAnswered },waitingCount },
    ...overrides,
  };
}

export const viewer = (answer: GameAnswer | null, waitingPosition: number | null = null) => ({
  answer,
  waitingPosition,
  invitedBy: null,
});

export const invitedBy = (name: string | null, answer: GameAnswer | null = null) => ({
  ...viewer(answer),
  invitedBy: { name },
});
