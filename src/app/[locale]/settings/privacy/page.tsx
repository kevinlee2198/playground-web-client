import { BlockedUsersDocument } from "@/app/api/read/blocked-users/blocked-users.generated";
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
import { BlockedUsersList } from "../blocked/blocked-users-list";
import { UserPreferencesDocument } from "../settings.generated";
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
    readFor("person", UserPreferencesDocument, {}, ({ me }) => me.preferences),
    readFor("person", BlockedUsersDocument, {}, (data) => data.blockedUsers),
    readFor(
      "person",
      FollowRequestsDocument,
      {},
      (data) => data.followRequests,
    ),
  ]);

  return (
    <div>
      <div className="mb-6">
        <TypographyH2 id="privacy-settings-heading">{t("privacy.title")}</TypographyH2>
        <TypographyMuted>{t("privacy.description")}</TypographyMuted>
      </div>

      {preferences.kind === "loaded" ? (
        <PrivacySettingsForm
          profileVisibility={preferences.data.profileVisibility}
          showGameHistory={preferences.data.showGameHistory}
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
        {blockedUsers.kind === "loaded" ? (
          <BlockedUsersList firstPage={blockedUsers.data} />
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
