import { FocusOnArrival } from "@/components/playground/arrival";
import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { SignInState } from "@/components/playground/sign-in-state";
import { TypographyH1, TypographyMuted } from "@/components/ui/typography";
import { todayAt } from "@/features/group/today-at";
import { NewWeeklyGame } from "@/features/group/weekly-game/new-weekly-game";
import { NewWeeklyGamePageDocument } from "@/features/group/weekly-game/weekly-game-pages.generated";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ after?: string | string[] }>;
}

function firstDayAfter(lastDay: string | null | undefined, today: string) {
  if (!lastDay || lastDay < today) return today;
  return Temporal.PlainDate.from(lastDay).add({ days: 1 }).toString();
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("groups.weekly");
  return { title: t("one"), robots: { index: false } };
}

export default function NewWeeklyGamePage(props: PageProps) {
  return pageFor("person", () => renderNewWeeklyGame(props));
}

async function renderNewWeeklyGame({ params, searchParams }: PageProps) {
  const [{ id: groupId }, { after }] = await Promise.all([params, searchParams]);
  const endedId = typeof after === "string" ? after : "";
  const read = await readFor(
    "person",
    NewWeeklyGamePageDocument,
    { groupId, endedId, hasEnded: endedId !== "" },
    ({ group }) => (endedId && !group?.series?.lastDay ? null : group),
  );
  if (read.kind === "signIn") return <SignInState />;
  if (read.kind === "failed") return <PageNotLoaded />;
  if (read.kind === "notFound" || !read.data.canUpdate) notFound();

  const { series: ended, ...group } = read.data;
  const today = todayAt(group.timezone);
  const t = await getTranslations("groups.weekly");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <FocusOnArrival />
      <div className="mb-6 space-y-2">
        <TypographyH1 className="text-left text-3xl">{t("one")}</TypographyH1>
        <TypographyMuted className="wrap-anywhere">{group.name}</TypographyMuted>
      </div>
      <NewWeeklyGame
        group={group}
        ended={ended}
        today={today}
        firstDay={firstDayAfter(ended?.lastDay, today)}
      />
    </div>
  );
}
