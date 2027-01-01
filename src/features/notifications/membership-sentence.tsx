import { useCurrentUser } from "@/components/auth/current-user";
import { communityPath } from "@/features/membership/community-path";
import { useTranslations } from "next-intl";
import type { NotifiedPlayerFragment, NotifiedTeamFragment } from "./membership-notification.generated";
import type { NotificationEntryFragment } from "./notification-item.generated";

type MembershipNotification = Extract<
  NotificationEntryFragment,
  {
    __typename:
      | "InvitationReceivedNotification"
      | "MemberJoinedNotification"
      | "MemberRemovedNotification"
      | "NameTakenNotification"
      | "TeamPlayerJoinedNotification"
      | "TeamPlayerLeftNotification";
  }
>;

export function membershipHref(notification: MembershipNotification): string | null {
  switch (notification.__typename) {
    case "InvitationReceivedNotification":
      return null;
    case "MemberJoinedNotification":
    case "NameTakenNotification": {
      const path = notification.community && communityPath(notification.community);
      return path && `${path}?tab=people`;
    }
    case "MemberRemovedNotification":
      switch (notification.community?.__typename) {
        case "Group":
          return `/group/${notification.community.id}`;
        case "League":
          return `/league/${notification.community.id}`;
        default:
          return null;
      }
    case "TeamPlayerJoinedNotification":
    case "TeamPlayerLeftNotification": {
      const { team } = notification;
      return team && `/league/${team.season.league.id}/team/${team.id}`;
    }
  }
}

function renderName(chunks: React.ReactNode) {
  return <strong className="font-semibold">{chunks}</strong>;
}

function named({ name }: { name: string | null }) {
  return { hasName: name ? "yes" : "no", name: name ?? "", link: renderName };
}

function inCommunity(community: { name: string } | null) {
  return { hasCommunity: community ? "yes" : "no", community: community?.name ?? "" };
}

function onTeam(team: NotifiedTeamFragment | null) {
  return {
    hasTeam: team ? "yes" : "no",
    team: team?.name ?? "",
    league: team?.season.league.name ?? "",
  };
}

export function MembershipSentence({ notification }: { notification: MembershipNotification }) {
  const t = useTranslations("notifications.templates.membership");
  const viewer = useCurrentUser()?.user?.username;

  function who(person: NotifiedPlayerFragment | undefined) {
    if (viewer && person?.user?.username === viewer) return { who: "you", name: "" };
    return { who: person?.name ? "named" : "other", name: person?.name ?? "" };
  }

  switch (notification.__typename) {
    case "InvitationReceivedNotification":
      return t.rich("InvitationReceivedNotification", {
        ...named(notification.inviter),
        ...inCommunity(notification.community),
      });
    case "MemberJoinedNotification":
      return t.rich("MemberJoinedNotification", {
        ...named(notification.person),
        ...inCommunity(notification.community),
      });
    case "MemberRemovedNotification":
      return t.rich("MemberRemovedNotification", {
        community: notification.communityName,
        link: renderName,
      });
    case "NameTakenNotification": {
      const typedName = notification.member?.typedName;
      return t.rich("NameTakenNotification", {
        ...named(notification.by),
        ...inCommunity(notification.community),
        hasTypedName: typedName ? "yes" : "no",
        typedName: typedName ?? "",
      });
    }
    case "TeamPlayerJoinedNotification":
      return t.rich("TeamPlayerJoinedNotification", {
        ...who(notification.player?.person),
        ...onTeam(notification.team),
        isCaptain: notification.player?.captain ? "yes" : "no",
        link: renderName,
      });
    case "TeamPlayerLeftNotification":
      return t.rich("TeamPlayerLeftNotification", {
        ...who(notification.player?.person),
        ...onTeam(notification.team),
        link: renderName,
      });
  }
}
