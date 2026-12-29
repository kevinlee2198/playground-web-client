import { BackButton } from "@/features/game-page/back-button";
import { CreateGameForm } from "@/features/game-page/form/create-game-form";
import { pageFor } from "@/components/playground/page-for";
import { TypographyH1 } from "@/components/ui/typography";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("game.actions.create"), robots: { index: false } };
}

export default function CreateGamePage() {
  return pageFor("person", async () => {
    const t = await getTranslations();

    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6">
          <BackButton label={t("game.detail.backToGames")} />
        </div>
        <TypographyH1 className="mb-8">{t("game.actions.create")}</TypographyH1>
        <CreateGameForm startDate={new Date()} />
      </div>
    );
  });
}
