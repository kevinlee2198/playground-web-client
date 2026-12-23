import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { TypographyH2, TypographyMuted } from "@/components/ui/typography";
import { getTranslations } from "next-intl/server";
import { loadUserPreferences } from "../actions";
import { GamesSettingsForm } from "./games-settings-form";

export default function GamesSettingsPage() {
  return pageFor("person", async () => {
    const [t, preferences] = await Promise.all([
      getTranslations("settings.games"),
      loadUserPreferences(),
    ]);

    return (
      <div>
        <div className="mb-6">
          <TypographyH2 id="games-settings-heading">{t("title")}</TypographyH2>
          <TypographyMuted>{t("description")}</TypographyMuted>
        </div>
        {preferences ? (
          <GamesSettingsForm
            measurementUnit={preferences.measurementUnit}
            preferredSports={preferences.preferredSports}
          />
        ) : (
          <PageLoadError headingId="games-settings-heading" />
        )}
      </div>
    );
  });
}
