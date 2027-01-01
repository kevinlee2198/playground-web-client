import { useTranslations } from "next-intl";
import type { NotificationEntryFragment } from "./notification-item.generated";

export type MembershipNotification = Extract<
  NotificationEntryFragment,
  { __typename: "InvitationReceivedNotification" }
>;

function renderName(chunks: React.ReactNode) {
  return <strong className="font-semibold">{chunks}</strong>;
}

export function MembershipSentence({ notification }: { notification: MembershipNotification }) {
  const t = useTranslations("notifications.templates.membership");

  function named(name: string | null | undefined) {
    return { hasName: name ? "yes" : "no", name: name ?? "", link: renderName };
  }

  function inCommunity(community: { name: string } | null) {
    return { hasCommunity: community ? "yes" : "no", community: community?.name ?? "" };
  }

  switch (notification.__typename) {
    case "InvitationReceivedNotification":
      return t.rich("InvitationReceivedNotification", {
        ...named(notification.inviter.name),
        ...inCommunity(notification.community),
      });
  }
}
