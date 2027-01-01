import { SportIcon } from "@/features/game/sport-icon";
import { GamesPart } from "@/features/league/games-part";
import { LeagueActions } from "@/features/league/league-actions";
import { FirstSeason } from "@/features/league/new-season";
import { NothingYet } from "@/features/league/nothing-yet";
import { loadSeasonTeams } from "@/features/league/reads/load-season-teams";
import { SeasonPartSkeleton } from "@/features/league/season-part-skeleton";
import { SeasonSelect } from "@/features/league/season-select";
import { SeasonTables } from "@/features/league/season-tables";
import { SeasonTeams, type SeasonTeamsProps } from "@/features/league/season-teams";
import { PeoplePart } from "@/features/membership/people-part";
import { FocusOnArrival } from "@/components/playground/arrival";
import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { PageTabs } from "@/components/playground/page-tabs";
import { SignInState } from "@/components/playground/sign-in-state";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import type { SportType } from "@/graphql/enums.generated";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache, Suspense, type ReactNode } from "react";
import {
  LeaguePageDocument,
  OwnTeamsDocument,
  SeasonTablesDocument,
  type OwnTeamFragment,
} from "@/features/league/league-page.generated";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ season?: string | string[] }>;
}

type OwnTeamsRead = Promise<ReadResult<OwnTeamFragment[]>>;

interface SeasonPartProps {
  leagueId: string;
  seasonId: string;
}

interface TablePartProps extends SeasonPartProps {
  sportType: SportType;
  ownTeams: OwnTeamsRead;
}

interface TeamsPartProps extends Omit<SeasonTeamsProps, "teams"> {
  forMembers: boolean;
}

const HEADING_ID = "league-name";

const readLeague = cache((id: string) =>
  readFor("anyone", LeaguePageDocument, { id }, ({ league }) => league),
);

async function readOwnTeams(variables: SeasonPartProps): OwnTeamsRead {
  return readFor(
    "anyone",
    OwnTeamsDocument,
    variables,
    ({ league }) => league && (league.viewerMember?.teams ?? []),
  );
}

async function marked(ownTeams: OwnTeamsRead): Promise<OwnTeamFragment[]> {
  const read = await ownTeams;
  return read.kind === "loaded" ? read.data : [];
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const asked = await asViewer(() => readLeague(id));
  const league =
    asked.kind === "asked" && asked.value.kind === "loaded" ? asked.value.data : null;

  return {
    title: league ? `${league.name} | Playground` : "League | Playground",
    robots: { index: false },
  };
}

export default function LeaguePage({ params, searchParams }: PageProps) {
  return pageFor("anyone", (viewer) => renderLeague(params, searchParams, viewer));
}

async function renderLeague(
  params: PageProps["params"],
  searchParams: PageProps["searchParams"],
  viewer: Viewer | null,
) {
  const [{ id }, { season: askedSeasonId }] = await Promise.all([params, searchParams]);
  const read = await readLeague(id);
  if (read.kind === "failed") return <PageNotLoaded />;

  if (read.kind === "notFound" && viewer) notFound();
  if (read.kind !== "loaded") return <SignInState />;

  const league = read.data;
  const seasons = league.seasons.edges.map(({ node }) => node);
  const shownSeasonId = askedSeasonId || (league.currentSeason?.id ?? seasons[0]?.id);
  const season = seasons.find((one) => one.id === shownSeasonId);
  if (askedSeasonId && !season) notFound();
  const seesPeople = league.viewerMember !== null || league.canAddMember;
  const ownTeams: OwnTeamsRead =
    season && league.viewerMember
      ? readOwnTeams({ leagueId: league.id, seasonId: season.id })
      : Promise.resolve({ kind: "loaded", data: [] });

  const t = await getTranslations();
  return (
    <LatestParamsProvider>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
        <FocusOnArrival />
        <div className="flex items-start justify-between gap-4">
          <TypographyH1 id={HEADING_ID} className="min-w-0 text-left text-3xl wrap-anywhere">
            {league.name}
          </TypographyH1>
          {league.viewerMember || league.canUpdate ? (
            <LeagueActions league={league} season={season} />
          ) : null}
        </div>
        <div className="mt-2 mb-6 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
          <TypographyMuted className="flex items-center gap-1.5">
            <SportIcon sportType={league.sportType} size="sm" />
            {t(`sports.${league.sportType}`)}
          </TypographyMuted>
          {season &&
            (seasons.length > 1 ? (
              <SeasonSelect seasons={seasons} seasonId={season.id} />
            ) : (
              <TypographyMuted>{season.name}</TypographyMuted>
            ))}
        </div>

        {season ? (
          <PageTabs
            tabs={[
              {
                value: "games",
                label: t("nav.games"),
                content: seasonPart(
                  <GamesPart
                    leagueId={league.id}
                    seasonId={season.id}
                    timezone={league.timezone}
                    headingId={HEADING_ID}
                  />,
                ),
              },
              {
                value: "table",
                label: t("leagues.tabs.table"),
                content: seasonPart(
                  <TablePart
                    leagueId={league.id}
                    seasonId={season.id}
                    sportType={league.sportType}
                    ownTeams={ownTeams}
                  />,
                ),
              },
              {
                value: "teams",
                label: t("leagues.tabs.teams"),
                content: seasonPart(
                  <TeamsPart
                    leagueId={league.id}
                    season={season}
                    copyFrom={seasons[seasons.indexOf(season) + 1]}
                    forMembers={seesPeople}
                  />,
                ),
              },
              ...(seesPeople
                ? [
                    {
                      value: "people",
                      label: t("membership.title"),
                      content: seasonPart(
                        <PeoplePart
                          of={{ leagueId: league.id, seasonId: season.id }}
                          headingId={HEADING_ID}
                          viewerMemberId={league.viewerMember?.id}
                          canInvite={league.canInvite}
                          canAddMember={league.canAddMember}
                        />,
                      ),
                    },
                  ]
                : []),
            ]}
          />
        ) : (
          <>
            <NothingYet missing="games.none" />
            {league.canUpdate ? <FirstSeason leagueId={league.id} /> : null}
          </>
        )}
      </div>
    </LatestParamsProvider>
  );
}

function seasonPart(part: ReactNode) {
  return <Suspense fallback={<SeasonPartSkeleton />}>{part}</Suspense>;
}

async function TablePart({ leagueId, seasonId, sportType, ownTeams }: TablePartProps) {
  const [tables, own] = await Promise.all([
    readFor(
      "anyone",
      SeasonTablesDocument,
      { leagueId, seasonId },
      ({ league }) => league?.season?.tables,
    ),
    marked(ownTeams),
  ]);
  if (tables.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} changesWith={seasonId} />;
  return <SeasonTables tables={tables.data} sportType={sportType} ownTeams={own} />;
}

async function TeamsPart({ forMembers, ...props }: TeamsPartProps) {
  const { leagueId, season } = props;
  const teams = await loadSeasonTeams({ leagueId, seasonId: season.id, forMembers });
  if (teams.kind !== "loaded") {
    return <PageLoadError headingId={HEADING_ID} changesWith={season.id} />;
  }
  return <SeasonTeams key={season.id} {...props} teams={teams.data} />;
}
