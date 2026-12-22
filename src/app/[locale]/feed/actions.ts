"use server";

import type { GameListFragment } from "@/graphql/game-list.generated";
import { authRequest } from "@/lib/graphql/request";
import { FeedGamesDocument } from "./feed.generated";

export async function loadFeedGames(
  first: number = 10,
  after?: string,
): Promise<GameListFragment | null> {
  try {
    const { data } = await authRequest(FeedGamesDocument, { first, after });
    return data?.followingActivityFeed ?? null;
  } catch (error) {
    console.error("Failed to load feed games:", error);
    return null;
  }
}
