import { FollowRequestsDocument } from "@/app/api/read/follow-requests/follow-requests.generated";
import {
  TypographyH2,
  TypographyH3,
  TypographyMuted,
} from "@/components/ui/typography";
import { Separator } from "@/components/ui/separator";
import { getTranslations } from "next-intl/server";
import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import type { BlockedUserEntry } from "../blocked/blocked-users-list";
import { BlockedUsersList } from "../blocked/blocked-users-list";
import { loadBlockedUsers, loadUserPreferences } from "../actions";
import { PrivacySettingsForm } from "./privacy-settings-form";
import { FollowRequestsList } from "@/components/profile/follow-requests-list";
import { readFor } from "@/lib/graphql/read-for";

export default function PrivacySettingsPage() {
  return pageFor("person", renderPrivacySettings);
}

async function renderPrivacySettings() {
  const [t, tBlock, tFollow, preferences, blockedUsers, followRequests] = await Promise.all([
    getTranslations("settings"),
    getTranslations("block"),
    getTranslations("follow"),
    loadUserPreferences(),
    loadBlockedUsers(50),
    readFor(
      "person",
      FollowRequestsDocument,
      { first: 20 },
      (data) => data.followRequests,
    ),
  ]);

  const blockedEntries: BlockedUserEntry[] | undefined =
    blockedUsers?.edges.map((edge) => ({
      userId: edge.node.id,
      displayName: edge.node.displayName,
      username: edge.node.username,
    }));

  return (
    <div>
      <div className="mb-6">
        <TypographyH2 id="privacy-settings-heading">{t("privacy.title")}</TypographyH2>
        <TypographyMuted>{t("privacy.description")}</TypographyMuted>
      </div>

      {preferences ? (
        <PrivacySettingsForm
          profileVisibility={preferences.profileVisibility}
          showGameHistory={preferences.showGameHistory}
        />
      ) : (
        <PageLoadError headingId="privacy-settings-heading" />
      )}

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
        {followRequests.kind === "loaded" ? (
          <FollowRequestsList firstPage={followRequests.data} />
        ) : (
          <PageLoadError headingId="follow-requests-heading" />
        )}
      </div>
    </div>
  );
}
