import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH1, TypographyH2, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { CardLink } from "@/features/league/card-link";
import { LeaguePageDocument } from "@/features/league/league-page.generated";
import { loadSeasonTeams } from "@/features/league/reads/load-season-teams";
import { Schedule } from "@/features/league/schedule/schedule";
import { SchedulePageDocument } from "@/features/league/schedule/schedule-page.generated";
import { shownPart } from "@/features/league/shown-part";
import { shownSeason } from "@/features/league/shown-season";
import { Link } from "@/i18n/navigation";
import { readFor } from "@/lib/graphql/read-for";
import { todayAt } from "@/lib/today-at";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ season?: string | string[]; division?: string | string[] }>;
}

const MAX_TEAMS = 40;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leagues.schedule");
  return { title: t("title"), robots: { index: false } };
}

export default function SchedulePage({ params, searchParams }: PageProps) {
  return pageFor("person", () => renderSchedule(params, searchParams));
}

async function renderSchedule(
  params: PageProps["params"],
  searchParams: PageProps["searchParams"],
) {
  const [{ id }, { season: askedSeasonId, division: askedDivisionId }] = await Promise.all([
    params,
    searchParams,
  ]);
  const read = await readFor("person", LeaguePageDocument, { id }, ({ league }) => league);
  if (read.kind === "signIn") return <SignInState />;
  if (read.kind === "failed") return <PageNotLoaded />;
  if (read.kind === "notFound") notFound();

  const league = read.data;
  const season = shownSeason(league, askedSeasonId);
  if (!season?.canUpdate) notFound();

  const division = season.divisions.find((one) => one.id === askedDivisionId);
  const ofSeason = { leagueId: league.id, seasonId: season.id };
  const [asked, allTeams] = await Promise.all([
    readFor("person", SchedulePageDocument, ofSeason, (data) => data.league?.season),
    loadSeasonTeams({ ...ofSeason, forMembers: false }),
  ]);
  if (asked.kind !== "loaded" || allTeams.kind !== "loaded") return <PageNotLoaded />;

  const schedulable = division
    ? asked.data.divisions.find((one) => one.id === division.id)
    : asked.data;
  const teams = division
    ? allTeams.data.filter((team) => team.division?.id === division.id)
    : allTeams.data;
  const t = await getTranslations("leagues.schedule");
  const seasonInAddress = `season=${season.id}`;

  let content: ReactNode;
  if (schedulable?.canPublishSchedule && teams.length <= MAX_TEAMS) {
    content = (
      <Schedule
        key={shownPart({ seasonId: season.id, divisionId: division?.id })}
        {...ofSeason}
        divisionId={division?.id}
        teams={teams}
        today={todayAt(league.timezone)}
      />
    );
  } else if (!schedulable?.canPublishSchedule && !division && season.divisions.length > 0) {
    content = (
      <section aria-labelledby="choose-division" className="space-y-4">
        <TypographyH2 id="choose-division" className="border-b-0 pb-0 text-xl">
          {t("chooseDivision")}
        </TypographyH2>
        <ul className="space-y-2">
          {season.divisions.map(({ id, name }) => (
            <li key={id}>
              <CardLink href={`/league/${league.id}/schedule?${seasonInAddress}&division=${id}`}>
                <TypographyP className="font-medium wrap-anywhere">{name}</TypographyP>
              </CardLink>
            </li>
          ))}
        </ul>
      </section>
    );
  } else {
    content = (
      <div className="space-y-4">
        <TypographyP>
          {schedulable?.canPublishSchedule
            ? t("tooManyTeams", { teams: teams.length, max: MAX_TEAMS })
            : t("notNow")}
        </TypographyP>
        <Link
          href={`/league/${league.id}?${seasonInAddress}`}
          className={cn(buttonVariants({ variant: "outline" }), "min-h-11")}
        >
          {t("backToLeague")}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 space-y-2">
        <TypographyH1 className="text-left text-3xl">{t("title")}</TypographyH1>
        <TypographyMuted className="wrap-anywhere">
          {[league.name, season.name, division?.name].filter(Boolean).join(" · ")}
        </TypographyMuted>
      </div>
      {content}
    </div>
  );
}
