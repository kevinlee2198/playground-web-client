import {
  TypographyH2,
  TypographyH3,
  TypographyMuted,
} from "@/components/ui/typography";
import { Separator } from "@/components/ui/separator";
import { redirect } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PageLoadError } from "@/components/playground/page-load-error";
import type { BlockedUserEntry } from "../blocked/blocked-users-list";
import { BlockedUsersList } from "../blocked/blocked-users-list";
import { loadBlockedUsers, loadUserPreferences } from "../actions";
import { PrivacySettingsForm } from "./privacy-settings-form";
import { FollowRequestsList } from "@/components/profile/follow-requests-list";

export default async function PrivacySettingsPage() {
  const [locale, t, tBlock, tFollow, preferences, blockedUsers] = await Promise.all([
    getLocale(),
    getTranslations("settings"),
    getTranslations("block"),
    getTranslations("follow"),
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
          <TypographyH3 id="blocked-users-heading">{tBlock("list.title")}</TypographyH3>
          <TypographyMuted>{tBlock("list.description")}</TypographyMuted>
        </div>
        {blockedEntries ? (
          <BlockedUsersList entries={blockedEntries} />
        ) : (
          <PageLoadError headingId="blocked-users-heading" />
        )}
      </div>

      <Separator className="my-6" />

      <div id="follow-requests">
        <div className="mb-4">
          <TypographyH3 id="follow-requests-heading">{tFollow("requests.title")}</TypographyH3>
          <TypographyMuted>{tFollow("requests.description")}</TypographyMuted>
        </div>
        <FollowRequestsList headingId="follow-requests-heading" />
      </div>
    </div>
  );
}
