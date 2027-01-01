import { NewLeagueForm } from "@/features/league/new-league-form";
import { pageFor } from "@/components/playground/page-for";
import { TypographyH1 } from "@/components/ui/typography";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("leagues");
  return { title: t("new.title"), robots: { index: false } };
}

export default function NewLeaguePage() {
  return pageFor("person", renderNewLeague);
}

async function renderNewLeague() {
  const t = await getTranslations("leagues");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <TypographyH1 className="mb-6 text-left text-3xl">{t("new.title")}</TypographyH1>
      <NewLeagueForm />
    </div>
  );
}
