import type { LeaguePageQuery } from "./league-page.generated";

type League = NonNullable<LeaguePageQuery["league"]>;

export function shownSeason(
  { currentSeason, seasons: { edges } }: Pick<League, "currentSeason" | "seasons">,
  askedId: string | string[] | undefined,
) {
  const shownId = askedId || (currentSeason?.id ?? edges[0]?.node.id);
  return edges.find(({ node }) => node.id === shownId)?.node;
}
