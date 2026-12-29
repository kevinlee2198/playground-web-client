import type { NextFixture } from "next/experimental/testmode/playwright";
import { ProfileGamesDocument } from "@/features/profile/profile-games.generated";
import { FeedGamesDocument } from "@/features/home/reads/feed-games.generated";
import { GamesDocument } from "@/features/find-games/reads/games.generated";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import { answer } from "./graphql-mock";
import { mockGameList } from "./mock-data/game-cards";

export function answerFeed(next: NextFixture, games?: GameCardFragment[]) {
  next.onFetch(
    answer(FeedGamesDocument, () => ({ data: { followingActivityFeed: mockGameList(games) } })),
  );
}

export function answerGames(next: NextFixture, games?: GameCardFragment[]) {
  next.onFetch(answer(GamesDocument, () => ({ data: { games: mockGameList(games) } })));
}

export function answerProfileGames(next: NextFixture, games: GameCardFragment[] = []) {
  next.onFetch(answer(ProfileGamesDocument, () => ({ data: { games: mockGameList(games) } })));
}
