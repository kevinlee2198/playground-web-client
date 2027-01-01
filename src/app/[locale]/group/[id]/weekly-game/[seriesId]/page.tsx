import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { todayAt } from "@/features/group/today-at";
import { ChangeWeeklyGame } from "@/features/group/weekly-game/change-weekly-game";
import { EndWeeklyGame } from "@/features/group/weekly-game/end-weekly-game";
import { SkipDates } from "@/features/group/weekly-game/skip-dates";
import { WeeklyGamePageDocument } from "@/features/group/weekly-game/weekly-game-pages.generated";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

interface PageProps {
  params: Promise<{ id: string; seriesId: string }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("groups.weekly");
  return { title: t("one"), robots: { index: false } };
}

export default function WeeklyGamePage({ params }: PageProps) {
  return pageFor("person", () => renderWeeklyGame(params));
}

async function renderWeeklyGame(params: PageProps["params"]) {
  const { id: groupId, seriesId } = await params;
  const read = await readFor(
    "person",
    WeeklyGamePageDocument,
    { groupId, seriesId },
    ({ group }) => group?.series && { ...group, series: group.series },
  );
  if (read.kind === "signIn") return <SignInState />;
  if (read.kind === "failed") return <PageNotLoaded />;
  if (read.kind === "notFound" || !read.data.series.canUpdate) notFound();

  const { name: groupName, timezone, series: weeklyGame } = read.data;
  const today = todayAt(timezone);
  const t = await getTranslations();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 space-y-2">
        <TypographyH1 className="text-left text-3xl wrap-anywhere">
          {weeklyGame.name ?? t(`sports.${weeklyGame.sportType}`)}
        </TypographyH1>
        <TypographyMuted className="wrap-anywhere">{groupName}</TypographyMuted>
      </div>
      <div className="space-y-10">
        <ChangeWeeklyGame groupId={groupId} weeklyGame={weeklyGame} today={today} />
        <SkipDates weeklyGame={weeklyGame} today={today} />
        <EndWeeklyGame groupId={groupId} weeklyGame={weeklyGame} today={today} />
      </div>
    </div>
  );
}
