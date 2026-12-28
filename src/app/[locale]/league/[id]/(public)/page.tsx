import { loadSeasonGames } from "@/app/api/read/season-games/load-season-games";
import { SportIcon } from "@/components/game/sport-icon";
import { LeagueTabs } from "@/components/league/league-tabs";
import { SeasonGames } from "@/components/league/season-games";
import { SeasonPartSkeleton } from "@/components/league/season-part-skeleton";
import { SeasonSelect } from "@/components/league/season-select";
import { SeasonTeams } from "@/components/league/season-teams";
import { StandingsTable } from "@/components/league/standings-table";
import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import { readFor } from "@/lib/graphql/read-for";
import { CalendarDays, Users, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache, Suspense, type ReactNode } from "react";
import {
  LeaguePageDocument,
  SeasonStandingsDocument,
  SeasonTeamsDocument,
} from "./league-page.generated";

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ season?: string | string[] }>;
}

interface SeasonPartProps {
  leagueId: string;
  seasonId: string;
}

const HEADING_ID = "league-name";

const readLeague = cache((id: string) =>
  readFor("anyone", LeaguePageDocument, { id }, ({ league }) => league),
);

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

  const league = read.kind === "loaded" ? read.data : null;
  const seasons = league?.seasons.edges.map(({ node }) => node) ?? [];
  const shownSeasonId = askedSeasonId || (league?.currentSeason?.id ?? seasons[0]?.id);
  const season = seasons.find((one) => one.id === shownSeasonId);

  if (!league || (askedSeasonId && !season)) {
    if (viewer && read.kind !== "signIn") notFound();
    return <SignInState />;
  }

  const t = await getTranslations();
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <TypographyH1 id={HEADING_ID} className="text-left text-3xl wrap-anywhere">
        {league.name}
      </TypographyH1>
      <div className="mt-2 mb-6 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
        <TypographyMuted className="flex items-center gap-1.5">
          <SportIcon sportType={league.sportType} size="sm" />
          {t(`sports.${league.sportType}`)}
        </TypographyMuted>
        {season && seasons.length > 1 ? (
          <SeasonSelect seasons={seasons} seasonId={season.id} />
        ) : (
          <TypographyMuted>{season?.name}</TypographyMuted>
        )}
      </div>

      {season ? (
        <LeagueTabs
          games={seasonPart(season.id, <GamesPart leagueId={league.id} seasonId={season.id} />)}
          table={seasonPart(season.id, <TablePart leagueId={league.id} seasonId={season.id} />)}
          teams={seasonPart(season.id, <TeamsPart leagueId={league.id} seasonId={season.id} />)}
        />
      ) : (
        <NothingYet icon={CalendarDays} title={t("leagues.games.none")} />
      )}
    </div>
  );
}

function seasonPart(seasonId: string, part: ReactNode) {
  return (
    <Suspense key={seasonId} fallback={<SeasonPartSkeleton />}>
      {part}
    </Suspense>
  );
}

async function GamesPart({ leagueId, seasonId }: SeasonPartProps) {
  const t = await getTranslations("leagues.games");
  const games = await loadSeasonGames({ leagueId, seasonId });
  if (games.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} />;
  if (games.data.edges.length === 0) return <NothingYet icon={CalendarDays} title={t("none")} />;
  return <SeasonGames leagueId={leagueId} seasonId={seasonId} firstPage={games.data} />;
}

async function TablePart({ leagueId, seasonId }: SeasonPartProps) {
  const t = await getTranslations("leagues.teams");
  const standings = await readFor(
    "anyone",
    SeasonStandingsDocument,
    { leagueId, seasonId },
    ({ league }) => league?.season?.standings,
  );
  if (standings.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} />;
  if (standings.data.length === 0) return <NothingYet icon={Users} title={t("none")} />;
  return <StandingsTable rows={standings.data} />;
}

async function TeamsPart({ leagueId, seasonId }: SeasonPartProps) {
  const t = await getTranslations("leagues.teams");
  const teams = await readFor(
    "anyone",
    SeasonTeamsDocument,
    { leagueId, seasonId },
    ({ league }) => league?.season?.teams,
  );
  if (teams.kind !== "loaded") return <PageLoadError headingId={HEADING_ID} />;
  if (teams.data.edges.length === 0) return <NothingYet icon={Users} title={t("none")} />;
  return <SeasonTeams teams={teams.data.edges.map(({ node }) => node)} />;
}

function NothingYet({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle className="font-display font-semibold">{title}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}
