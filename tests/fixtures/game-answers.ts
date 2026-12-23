import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GamePageDocument,
  GamePageViewerDocument,
} from "@/app/[locale]/game/[id]/game-page.generated";
import { GameCatchUpDocument } from "@/app/api/games/[id]/live/game-catch-up.generated";
import {
  SPORT_CATEGORIES,
  type StatCategoryKey,
  type StatsFragment,
} from "@/lib/stats/categories";
import { STATS_QUERIES } from "@/lib/stats/queries";
import { isKnownSport } from "@/lib/constants";
import { answer } from "./graphql-mock";
import { mockGame, type MockGame } from "./mock-data/games";
import { TEST_BACKEND_USER_ID } from "./test-ids";

const FAILED_READ = { data: null };

function answerGame(next: NextFixture, game: MockGame | null) {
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

type MockStats = {
  [K in StatCategoryKey]?: StatsFragment<K>[] | null;
};

function answerStats<K extends StatCategoryKey>(
  next: NextFixture,
  category: K,
  rows: StatsFragment<K>[] | null = [],
) {
  next.onFetch(
    answer(STATS_QUERIES[category], ({ first, after }) => {
      if (!rows) return FAILED_READ;
      const start = Number(after ?? 0);
      const end = start + first;
      return {
        data: {
          stats: {
            edges: rows.slice(start, end).map((node) => ({ node })),
            pageInfo: { hasNextPage: end < rows.length, endCursor: String(end) },
          },
        },
      };
    }),
  );
}

function answerGameStats(next: NextFixture, game: MockGame, stats: MockStats) {
  if (!isKnownSport(game.sportType)) return;
  for (const category of SPORT_CATEGORIES[game.sportType]) {
    answerStats(next, category, stats[category]);
  }
}

export function answerVisitedGamePage(
  next: NextFixture,
  overrides?: Partial<MockGame>,
  stats: MockStats = {},
) {
  const game = mockGame(overrides);
  answerGame(next, game);
  if (game.visibility !== "PRIVATE") answerGameStats(next, game, stats);
}

export function answerGamePage(
  next: NextFixture,
  overrides?: Partial<MockGame>,
  stats: MockStats = {},
) {
  const game = mockGame(overrides);
  answerGame(next, game);
  answerViewer(next);
  answerGameStats(next, game, stats);
}

export function answerCatchUp(
  next: NextFixture,
  overrides?: Partial<MockGame>,
  stats: MockStats = {},
) {
  const game = mockGame(overrides);
  next.onFetch(answer(GameCatchUpDocument, () => ({ data: { game } })));
  answerGameStats(next, game, stats);
}
