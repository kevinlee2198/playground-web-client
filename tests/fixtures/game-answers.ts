import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GamePageDocument,
  type GamePageQuery,
  GamePageViewerDocument,
} from "@/app/[locale]/game/[id]/game-page.generated";
import type {
  GameDetailFragment,
  GameWithStatsFragment,
} from "@/components/game/live/game-detail-client.generated";
import { isKnownSport } from "@/lib/constants";
import { SPORT_CATEGORIES } from "@/lib/stats/categories";
import type { GameStatsFragment } from "@/lib/stats/game-stats.generated";
import { answer } from "./graphql-mock";
import { mockGameStats } from "./mock-data/game-stats";
import { mockGame, type MockGame } from "./mock-data/games";
import { TEST_BACKEND_USER_ID } from "./test-ids";

function answerGame(next: NextFixture, game: GamePageQuery["game"]) {
  next.onFetch(answer(GamePageDocument, () => ({ data: { game } })));
}

function answerViewer(next: NextFixture) {
  next.onFetch(
    answer(GamePageViewerDocument, () => ({ data: { me: { id: TEST_BACKEND_USER_ID } } })),
  );
}

export function answerVisitedMissingGamePage(next: NextFixture) {
  answerGame(next, null);
}

export function answerMissingGamePage(next: NextFixture) {
  answerGame(next, null);
  answerViewer(next);
}

export type MockStats = Partial<GameStatsFragment> | null;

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
