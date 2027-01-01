import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GamePageDocument,
  type GamePageQuery,
} from "@/features/game-page/game-page.generated";
import type { AnswerGameMutation } from "@/features/game/answers/answer-game.generated";
import type { AnswerableGameFragment } from "@/features/game/answers/answerable-game.generated";
import type {
  GameDetailFragment,
  GameWithStatsFragment,
} from "@/features/game/game-detail.generated";
import { isKnownSport } from "@/lib/constants";
import { SPORT_CATEGORIES } from "@/features/stats/categories";
import type { GameStatsFragment } from "@/features/stats/game-stats.generated";
import { answer } from "./graphql-mock";
import { mockGameCard } from "./mock-data/game-cards";
import { mockGameStats } from "./mock-data/game-stats";
import { mockAnswers, mockGame, type MockGame } from "./mock-data/games";
import { answerViewer } from "./viewer-answers";

function answerGame(next: NextFixture, game: GamePageQuery["game"]) {
  next.onFetch(answer(GamePageDocument, () => ({ data: { game } })));
}

export function answerVisitedMissingGamePage(next: NextFixture) {
  answerGame(next, null);
}

export function answerMissingGamePage(next: NextFixture) {
  answerGame(next, null);
  answerViewer(next);
}

type SavedGame = Extract<
  AnswerGameMutation["answerGame"],
  { __typename: "AnswerGameResponse" }
>["game"];

interface SavedAnswer extends Partial<Omit<SavedGame, "viewerAthlete">> {
  viewerAthlete?: AnswerableGameFragment["viewerAthlete"];
}

export function mockSavedAnswer({ viewerAthlete = null, ...after }: SavedAnswer) {
  return {
    __typename: "AnswerGameResponse" as const,
    game: {
      ...mockGameCard({ id: "game-1" }),
      answers: mockAnswers(),
      ...after,
      viewerAthlete: viewerAthlete && { id: "my-place", ...viewerAthlete },
    },
  };
}

type MockStats = Partial<GameStatsFragment> | null;

export function withStats<TGame extends GameDetailFragment>(
  game: TGame,
  stats: MockStats,
): TGame & GameWithStatsFragment {
  if (!stats) return { ...game, stats: null };
  const categories = isKnownSport(game.sportType) ? SPORT_CATEGORIES[game.sportType] : [];
  const emptyLists = Object.fromEntries(categories.map((category) => [category, []]));
  return { ...game, stats: mockGameStats({ ...emptyLists, ...stats }) };
}

export function answerVisitedGamePage(
  next: NextFixture,
  overrides?: Partial<MockGame>,
  stats: MockStats = {},
) {
  answerGame(next, withStats(mockGame(overrides), stats));
}

export function answerGamePage(
  next: NextFixture,
  overrides?: Partial<MockGame>,
  stats: MockStats = {},
) {
  answerGame(next, withStats(mockGame(overrides), stats));
  answerViewer(next);
}
