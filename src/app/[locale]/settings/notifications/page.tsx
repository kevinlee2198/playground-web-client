import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import {
  TypographyH2,
  TypographyMuted,
} from "@/components/ui/typography";
import { getTranslations } from "next-intl/server";
import { loadUserPreferences } from "../actions";
import { NotificationsSettingsForm } from "./notifications-settings-form";

export default function NotificationsSettingsPage() {
  return pageFor("person", async () => {
    const [t, preferences] = await Promise.all([
      getTranslations("settings.notifications"),
      loadUserPreferences(),
    ]);

    return (
      <div>
        <div className="mb-6">
          <TypographyH2 id="notifications-settings-heading">{t("title")}</TypographyH2>
          <TypographyMuted>{t("description")}</TypographyMuted>
        </div>
        {preferences ? (
          <NotificationsSettingsForm
            notificationsEnabled={preferences.notificationsEnabled}
            emailDigestFrequency={preferences.emailDigestFrequency}
          />
        ) : (
          <PageLoadError headingId="notifications-settings-heading" />
        )}
      </div>
    );
  });
}
