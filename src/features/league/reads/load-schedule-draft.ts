import { readFor } from "@/lib/graphql/read-for";
import { loadSeasonTeams } from "./load-season-teams";
import { ScheduleDraftDocument, type ScheduleDraftQueryVariables } from "./schedule-draft.generated";

export async function loadScheduleDraft(variables: ScheduleDraftQueryVariables) {
  const games = await readFor(
    "person",
    ScheduleDraftDocument,
    variables,
    ({ league }) => league?.season?.scheduleDraft,
  );
  if (games.kind !== "loaded") return games;

  // With one evening only, a team that is free is in none of the games.
  const { leagueId, seasonId, input } = variables;
  const teams = await loadSeasonTeams({ leagueId, seasonId, forMembers: false });
  if (teams.kind !== "loaded") return teams;
  return {
    kind: "loaded" as const,
    data: {
      games: games.data,
      teams: teams.data.filter(
        ({ division }) => !input.divisionId || division?.id === input.divisionId,
      ),
    },
  };
}
