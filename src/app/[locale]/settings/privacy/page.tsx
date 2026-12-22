import {
  TypographyH2,
  TypographyH3,
  TypographyMuted,
} from "@/components/ui/typography";
import { Separator } from "@/components/ui/separator";
import { redirect } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import type { BlockedUserEntry } from "../blocked/blocked-users-list";
import { BlockedUsersList } from "../blocked/blocked-users-list";
import { loadBlockedUsers, loadUserPreferences } from "../actions";
import { PrivacySettingsForm } from "./privacy-settings-form";
import { FollowRequestsList } from "@/components/profile/follow-requests-list";

export default async function PrivacySettingsPage() {
  const [locale, t, tFollow, preferences, blockedUsers] = await Promise.all([
    getLocale(),
    getTranslations("settings"),
    getTranslations("profile.follow"),
    loadUserPreferences(),
    loadBlockedUsers(50),
  ]);

  if (!preferences) {
    redirect({ href: "/", locale });
    return;
  }

  const blockedEntries: BlockedUserEntry[] | undefined =
    blockedUsers?.edges.map((edge) => ({
      userId: edge.node.id,
      displayName: edge.node.displayName,
      username: edge.node.username,
    }));

  return (
    <div>
      <div className="mb-6">
        <TypographyH2>{t("privacy.title")}</TypographyH2>
        <TypographyMuted>{t("privacy.description")}</TypographyMuted>
      </div>

      <PrivacySettingsForm
        profileVisibility={preferences.profileVisibility}
        showOnlineStatus={preferences.showOnlineStatus}
        showGameHistory={preferences.showGameHistory}
        showStatistics={preferences.showStatistics}
      />

      <Separator className="my-6" />

      <div>
        <div className="mb-4">
          <TypographyH3>{t("privacy.blockedUsers")}</TypographyH3>
          <TypographyMuted>{t("blocked.description")}</TypographyMuted>
        </div>
        {blockedEntries ? (
          <BlockedUsersList entries={blockedEntries} />
        ) : (
          <TypographyMuted>{tFollow("loadError")}</TypographyMuted>
        )}
      </div>

      <Separator className="my-6" />

      <div id="follow-requests">
        <div className="mb-4">
          <TypographyH3>{t("followRequests.title")}</TypographyH3>
          <TypographyMuted>{t("followRequests.description")}</TypographyMuted>
        </div>
        <FollowRequestsList />
      </div>
    </div>
  );
}
