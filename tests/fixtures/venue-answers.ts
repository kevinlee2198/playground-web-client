import type { NextFixture } from "next/experimental/testmode/playwright";
import { GamesDocument } from "@/features/find-games/reads/games.generated";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import {
  LatestGamesAtVenueDocument,
  VenuePageDocument,
  type VenuePageQuery,
} from "@/features/venue/venue-page.generated";
import { answer } from "./graphql-mock";
import { mockGameList } from "./mock-data/game-cards";
import { mockVenue } from "./mock-data/venue";

export function answerVenue(
  next: NextFixture,
  overrides?: Partial<NonNullable<VenuePageQuery["venue"]>>,
) {
  const venue = { ...mockVenue(), sports: ["BASKETBALL" as const], ...overrides };
  next.onFetch(answer(VenuePageDocument, () => ({ data: { venue } })));
}

export function answerVenueGames(
  next: NextFixture,
  { coming = [], latest = [] }: { coming?: GameCardFragment[]; latest?: GameCardFragment[] } = {},
) {
  next.onFetch(answer(GamesDocument, () => ({ data: { games: mockGameList(coming) } })));
  answerLatestGames(next, latest);
}

export function answerLatestGames(next: NextFixture, games: GameCardFragment[] = []) {
  next.onFetch(
    answer(LatestGamesAtVenueDocument, () => ({
      data: { games: { edges: games.map((node) => ({ node })) } },
    })),
  );
}
