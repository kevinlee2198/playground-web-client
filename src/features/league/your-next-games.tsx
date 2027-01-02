import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH2 } from "@/components/ui/typography";
import { GameSort, GameStatus } from "@/graphql/enums.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { getTranslations } from "next-intl/server";
import type { OwnTeamFragment } from "./league-page.generated";
import { loadSeasonGames } from "./reads/load-season-games";
import { GameRow } from "./season-games";
import { shownPart } from "./shown-part";

const YOUR_NEXT_GAMES_ID = "your-next-games";

interface YourNextGamesProps {
  leagueId: string;
  seasonId: string;
  divisionId?: string;
  headingId: string;
  ownTeams: Promise<ReadResult<OwnTeamFragment[]>>;
}

export async function YourNextGames({
  leagueId,
  seasonId,
  divisionId,
  headingId,
  ownTeams,
}: YourNextGamesProps) {
  const teams = await ownTeams;
  const startAfter = Temporal.Now.instant().toString();
  const reads = await Promise.all(
    (teams.kind === "loaded" ? teams.data : []).map(({ id: leagueTeamId }) =>
      loadSeasonGames({
        leagueId,
        seasonId,
        sort: GameSort.SCHEDULED_AT_ASC,
        first: 1,
        filter: { leagueTeamId, divisionId, startAfter, statuses: [GameStatus.SCHEDULED] },
      }),
    ),
  );

  const found = reads.flatMap((read) => (read.kind === "loaded" ? read.data.edges : []));
  const games = [...new Map(found.map(({ node }) => [node.id, node])).values()].sort(
    (a, b) => Date.parse(a.startDate) - Date.parse(b.startDate),
  );
  const isFailed = [teams, ...reads].some(({ kind }) => kind !== "loaded");
  if (games.length === 0 && !isFailed) return null;

  const t = await getTranslations("leagues.games");
  return (
    <section aria-labelledby={YOUR_NEXT_GAMES_ID} className="mb-6">
      <TypographyH2 id={YOUR_NEXT_GAMES_ID} className="mb-2 border-b-0 pb-0 text-lg">
        {t("yourNext")}
      </TypographyH2>
      <ul className="space-y-2">
        {games.map((game) => (
          <li key={game.id}>
            <GameRow game={game} withDay />
          </li>
        ))}
      </ul>
      {isFailed ? (
        <PageLoadError headingId={headingId} changesWith={shownPart({ seasonId, divisionId })} />
      ) : null}
    </section>
  );
}
