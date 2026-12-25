import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  DiscoverGamesDocument,
  FilteredGamesDocument,
} from "@/app/[locale]/games/games-page.generated";
import { HomeGamesDocument } from "@/app/[locale]/home.generated";
import { ProfileGamesDocument } from "@/app/[locale]/user/[username]/profile-games.generated";
import { FeedGamesDocument } from "@/app/api/read/feed-games/feed-games.generated";
import type { GameCardFragment } from "@/components/game/game-card.generated";
import { answer } from "./graphql-mock";
import { mockGameList } from "./mock-data/game-cards";

export function answerPublicHome(next: NextFixture, games?: GameCardFragment[]) {
  next.onFetch(answer(HomeGamesDocument, () => ({ data: { games: mockGameList(games) } })));
}

export function answerFeed(next: NextFixture, games?: GameCardFragment[]) {
  next.onFetch(
    answer(FeedGamesDocument, () => ({ data: { followingActivityFeed: mockGameList(games) } })),
  );
}

export function answerDiscover(next: NextFixture, games?: GameCardFragment[]) {
  next.onFetch(answer(DiscoverGamesDocument, () => ({ data: { games: mockGameList(games) } })));
}

export function answerGames(next: NextFixture, games?: GameCardFragment[]) {
  next.onFetch(answer(FilteredGamesDocument, () => ({ data: { games: mockGameList(games) } })));
}

export function answerProfileGames(next: NextFixture, games: GameCardFragment[] = []) {
  next.onFetch(answer(ProfileGamesDocument, () => ({ data: { games: mockGameList(games) } })));
}
