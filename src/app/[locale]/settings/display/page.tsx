import { pageFor } from "@/components/playground/page-for";
import { TypographyH2, TypographyMuted } from "@/components/ui/typography";
import { getTranslations } from "next-intl/server";
import { DisplaySettingsForm } from "@/features/settings/display-settings-form";

export default function DisplaySettingsPage() {
  return pageFor("person", async () => {
    const t = await getTranslations("settings.display");

    return (
      <div>
        <div className="mb-6">
          <TypographyH2>{t("title")}</TypographyH2>
          <TypographyMuted>{t("description")}</TypographyMuted>
        </div>
        <DisplaySettingsForm />
      </div>
    );
  });
}
