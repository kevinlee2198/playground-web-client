interface LeagueWithSeasons<TSeason> {
  currentSeason: { id: string } | null;
  seasons: { edges: { node: TSeason }[] };
}

export function shownSeason<TSeason extends { id: string }>(
  { currentSeason, seasons: { edges } }: LeagueWithSeasons<TSeason>,
  askedId: string | string[] | undefined,
): TSeason | undefined {
  const shownId = askedId || (currentSeason?.id ?? edges[0]?.node.id);
  return edges.find(({ node }) => node.id === shownId)?.node;
}
