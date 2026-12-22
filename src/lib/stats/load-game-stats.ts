import "server-only";

import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { isKnownSport } from "@/lib/constants";
import { authRequest } from "@/lib/graphql/request";
import {
  type GameStatsSnapshot,
  SPORT_CATEGORIES,
  type StatCategoryKey,
  type StatsRows,
} from "@/lib/stats/categories";
import { STATS_QUERIES } from "@/lib/stats/queries";
import { isUserStatsRow } from "@/lib/types/stats/base";

const PAGE_SIZE = 100;

interface StatsPage<K extends StatCategoryKey> {
  rows: StatsRows<K>;
  next: string | null;
}

async function loadPage<K extends StatCategoryKey>(
  category: K,
  gameId: string,
  after: string | null,
): Promise<StatsPage<K>> {
  const { data } = await authRequest(STATS_QUERIES[category], {
    gameId,
    first: PAGE_SIZE,
    after,
  });
  if (!data?.stats) throw new Error("No stats in the answer");

  const { edges, pageInfo } = data.stats;
  if (pageInfo.hasNextPage && !pageInfo.endCursor) {
    throw new Error("There is a next page but no cursor to it");
  }
  return {
    rows: edges.map(({ node }) => node).filter(isUserStatsRow),
    next: pageInfo.hasNextPage ? pageInfo.endCursor : null,
  };
}

async function loadRows<K extends StatCategoryKey>(
  category: K,
  gameId: string,
): Promise<StatsRows<K> | null> {
  try {
    const all: StatsRows<K> = [];
    const usedCursors = new Set<string>();
    let after: string | null = null;
    do {
      const page: StatsPage<K> = await loadPage(category, gameId, after);
      all.push(...page.rows);
      after = page.next;
      if (after !== null) {
        if (usedCursors.has(after)) {
          throw new Error("The cursor to the next page leads back to an earlier one");
        }
        usedCursors.add(after);
      }
    } while (after !== null);
    return all;
  } catch (error) {
    console.error(`Failed to load ${category} stats:`, error);
    return null;
  }
}

export async function loadGameStats({
  id,
  sportType,
}: Pick<GameDetailFragment, "id" | "sportType">): Promise<GameStatsSnapshot> {
  if (!isKnownSport(sportType)) return {};

  return Object.fromEntries(
    await Promise.all(
      SPORT_CATEGORIES[sportType].map(async (category) => [category, await loadRows(category, id)]),
    ),
  );
}
