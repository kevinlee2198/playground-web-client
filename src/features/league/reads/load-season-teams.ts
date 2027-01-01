import { readAllPages } from "@/lib/graphql/read-all-pages";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import type { SeasonTeamFragment } from "../season-teams.generated";
import { SeasonTeamsDocument, type SeasonTeamsQueryVariables } from "./season-teams.generated";

export function loadSeasonTeams(
  season: Omit<SeasonTeamsQueryVariables, "after">,
): Promise<ReadResult<SeasonTeamFragment[]>> {
  return readAllPages((after) =>
    readFor(
      "anyone",
      SeasonTeamsDocument,
      { ...season, after },
      ({ league }) => league?.season?.teams,
    ),
  );
}
