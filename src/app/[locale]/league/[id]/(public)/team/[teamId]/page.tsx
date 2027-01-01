import { GamesPart } from "@/features/league/games-part";
import { SeasonPartSkeleton } from "@/features/league/season-part-skeleton";
import { TeamMark } from "@/features/league/team-mark";
import { TeamPageDocument, TeamRecordsDocument } from "@/features/league/team-page.generated";
import { TeamRecord } from "@/features/league/team-record";
import { FocusOnArrival } from "@/components/playground/arrival";
import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { Skeleton } from "@/components/ui/skeleton";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { Link } from "@/i18n/navigation";
import type { Viewer } from "@/lib/graphql/access-token";
import { asViewer } from "@/lib/graphql/as-viewer";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

interface PageProps {
  params: Promise<{ locale: string; id: string; teamId: string }>;
}

const HEADING_ID = "team-name";

const readTeam = cache((leagueId: string, teamId: string) =>
  readFor(
    "anyone",
    TeamPageDocument,
    { leagueId, teamId },
    ({ league }) => league?.team && { league, team: league.team },
  ),
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id, teamId } = await params;
  const asked = await asViewer(() => readTeam(id, teamId));
  const read = asked.kind === "asked" && asked.value.kind === "loaded" ? asked.value.data : null;

  return {
    title: read ? `${read.team.name}, ${read.league.name} | Playground` : "Team | Playground",
    robots: { index: false },
  };
}

export default function TeamPage({ params }: PageProps) {
  return pageFor("anyone", (viewer) => renderTeam(params, viewer));
}

async function renderTeam(params: PageProps["params"], viewer: Viewer | null) {
  const { id, teamId } = await params;
  const read = await readTeam(id, teamId);
  if (read.kind === "failed") return <PageNotLoaded />;

  if (read.kind === "notFound" && viewer) notFound();
  if (read.kind !== "loaded") return <SignInState />;

  const { league, team } = read.data;
  const { season } = team;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
      <FocusOnArrival />
      <div className="flex items-center gap-3">
        <TeamMark color={team.color} />
        <TypographyH1 id={HEADING_ID} className="min-w-0 text-left text-3xl wrap-anywhere">
          {team.name}
        </TypographyH1>
      </div>
      <TypographyMuted className="mt-2 wrap-anywhere">
        <Link
          href={`/league/${league.id}?season=${season.id}`}
          className="underline underline-offset-4 hover:text-foreground"
        >
          {league.name} · {season.name}
        </Link>
      </TypographyMuted>
      <div className="mt-2 mb-6">
        <Suspense fallback={<Skeleton className="h-5 w-40" />}>
          <RecordPart leagueId={league.id} seasonId={season.id} teamId={team.id} />
        </Suspense>
      </div>

      <LatestParamsProvider>
        <Suspense fallback={<SeasonPartSkeleton />}>
          <GamesPart
            leagueId={league.id}
            seasonId={season.id}
            timezone={league.timezone}
            leagueTeamId={team.id}
            headingId={HEADING_ID}
          />
        </Suspense>
      </LatestParamsProvider>
    </div>
  );
}

interface RecordPartProps {
  leagueId: string;
  seasonId: string;
  teamId: string;
}

async function RecordPart({ leagueId, seasonId, teamId }: RecordPartProps) {
  const standings = await readFor(
    "anyone",
    TeamRecordsDocument,
    { leagueId, seasonId },
    ({ league }) => league?.season?.standings,
  );
  if (standings.kind !== "loaded") {
    return <PageLoadError headingId={HEADING_ID} changesWith={teamId} />;
  }
  return <TeamRecord record={standings.data.find(({ team }) => team.id === teamId)} />;
}
