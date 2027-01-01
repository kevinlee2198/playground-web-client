import type { Page } from "@/hooks/use-next-pages";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import type { SeasonTeamFragment } from "../season-teams.generated";
import { SeasonTeamsDocument, type SeasonTeamsQueryVariables } from "./season-teams.generated";

type SeasonTeamsPage = Page<{ node: SeasonTeamFragment }>;

export async function loadSeasonTeams(
  season: Omit<SeasonTeamsQueryVariables, "after">,
): Promise<ReadResult<SeasonTeamFragment[]>> {
  const teams: SeasonTeamFragment[] = [];
  let after: string | null = null;
  do {
    const read: ReadResult<SeasonTeamsPage> = await readFor(
      "anyone",
      SeasonTeamsDocument,
      { ...season, after },
      ({ league }) => league?.season?.teams,
    );
    if (read.kind !== "loaded") return read;
    teams.push(...read.data.edges.map(({ node }) => node));
    after = read.data.pageInfo.hasNextPage ? read.data.pageInfo.endCursor : null;
  } while (after);
  return { kind: "loaded", data: teams };
}
