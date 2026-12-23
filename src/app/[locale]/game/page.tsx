import { BackButton } from "@/components/game/back-button";
import { CreateGameForm } from "@/components/game/create-game-form";
import { TypographyH1 } from "@/components/ui/typography";
import { redirect } from "@/i18n/navigation";
import { currentSession } from "@/lib/graphql/access-token";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("game.actions.create") };
}

export default async function CreateGamePage() {
  const t = await getTranslations();

  const session = await currentSession();
  if (!session?.user) {
    redirect({ href: "/", locale: await getLocale() });
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6">
        <BackButton label={t("game.detail.backToGames")} />
      </div>
      <TypographyH1 className="mb-8">{t("game.actions.create")}</TypographyH1>
      <CreateGameForm />
    </main>
  );
}
