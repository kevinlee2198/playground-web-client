"use client";

import {
  approveFollowRequest,
  declineFollowRequest,
} from "@/components/profile/follow-request-actions";
import { Button } from "@/components/ui/button";
import { TypographyMuted, TypographyP, TypographySmall } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { Translator } from "@/i18n/translator";
import { formatGameDate, type GameDateFormatter } from "@/lib/game-date";
import type { KnownNotification, Notification } from "@/lib/types/notification";
import { isKnownNotificationType } from "@/lib/types/notification";
import { cn } from "@/lib/utils";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

type FollowRequestAction = "approved" | "declined";

interface NotificationContent {
  title: string | null;
  body: React.ReactNode;
  href: string | null;
  followRequest?: { id: string; requesterName: string } | null;
}

function renderLink(chunks: React.ReactNode): React.ReactNode {
  return <strong className="font-semibold">{chunks}</strong>;
}

function getKnownNotificationContent(
  notification: KnownNotification,
  tNotif: Translator<"notifications.templates">,
  tSports: Translator<"sports">,
  format: GameDateFormatter,
): NotificationContent | null {
  switch (notification.__typename) {
    case "NewFollowerNotification":
      if (!notification.follower) return null;
      return {
        title: tNotif("title.NewFollowerNotification"),
        body: tNotif.rich("body.NewFollowerNotification", {
          displayName: notification.follower.displayName,
          link: renderLink,
        }),
        href: `/user/${notification.follower.username}`,
      };
    case "GameStartedNotification": {
      const { game } = notification;
      return {
        title: tNotif("title.GameStartedNotification"),
        body: tNotif.rich("body.GameStartedNotification", {
          hasGame: game ? "yes" : "no",
          sportType: game ? tSports(game.sportType) : "",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "AddedToGameNotification": {
      const { game, addedBy } = notification;
      return {
        title: tNotif("title.AddedToGameNotification"),
        body: tNotif.rich("body.AddedToGameNotification", {
          hasAddedBy: addedBy ? "yes" : "no",
          displayName: addedBy?.displayName ?? "",
          hasGame: game ? "yes" : "no",
          sportType: game ? tSports(game.sportType) : "",
          date: game ? formatGameDate(format, game, "notification") : "",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "GameInvitationReceivedNotification": {
      const { game, inviter } = notification;
      if (!inviter) return null;
      return {
        title: tNotif("title.GameInvitationReceivedNotification"),
        body: tNotif.rich("body.GameInvitationReceivedNotification", {
          inviterName: inviter.displayName,
          hasGame: game ? "yes" : "no",
          sportType: game ? tSports(game.sportType) : "",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "FollowRequestReceivedNotification":
      if (!notification.requester) return null;
      return {
        title: tNotif("title.FollowRequestReceivedNotification"),
        body: tNotif.rich("body.FollowRequestReceivedNotification", {
          displayName: notification.requester.displayName,
          link: renderLink,
        }),
        href: `/user/${notification.requester.username}`,
        followRequest: notification.followRequest && {
          id: notification.followRequest.id,
          requesterName: notification.requester.displayName,
        },
      };
    case "FollowRequestApprovedNotification":
      if (!notification.approver) return null;
      return {
        title: tNotif("title.FollowRequestApprovedNotification"),
        body: tNotif.rich("body.FollowRequestApprovedNotification", {
          displayName: notification.approver.displayName,
          link: renderLink,
        }),
        href: `/user/${notification.approver.username}`,
      };
  }
}

function getNotificationContent(
  notification: Notification,
  tNotif: Translator<"notifications.templates">,
  tSports: Translator<"sports">,
  format: GameDateFormatter,
): NotificationContent {
  const knownContent = isKnownNotificationType(notification)
    ? getKnownNotificationContent(notification, tNotif, tSports, format)
    : null;

  return (
    knownContent ?? { title: null, body: tNotif("unknown"), href: null }
  );
}

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (id: string) => Promise<void>;
}

export function NotificationItem({
  notification,
  onMarkAsRead,
}: NotificationItemProps) {
  const tNotif = useTranslations("notifications.templates");
  const tSports = useTranslations("sports");
  const tFollow = useTranslations("follow.requests");
  const tCommon = useTranslations("common");
  const formatter = useFormatter();
  const now = useNow();
  const [requestAction, setRequestAction] = useState<FollowRequestAction | null>(null);
  const [isActionPending, startActionTransition] = useTransition();

  const content = getNotificationContent(notification, tNotif, tSports, formatter);

  function markAsRead() {
    if (!notification.isRead) void onMarkAsRead(notification.id);
  }

  function handleFollowRequestAction(
    requestId: string,
    action: FollowRequestAction,
  ) {
    const execute = action === "approved" ? approveFollowRequest : declineFollowRequest;
    const errorKey = action === "approved" ? "approveError" : "declineError";

    startActionTransition(async () => {
      const result = await execute(requestId).catch(() => null);
      if (result?.success) {
        setRequestAction(action);
        markAsRead();
      } else {
        toast.add({ title: tFollow(errorKey), type: "error" });
      }
    });
  }

  const relativeTime = formatter.relativeTime(
    new Date(notification.createdDate),
    now,
  );

  const isFollowRequestReceived =
    notification.__typename === "FollowRequestReceivedNotification";

  function renderFollowRequestActions() {
    if (requestAction) {
      return (
        <TypographySmall className="mt-2 text-muted-foreground">
          {tFollow(requestAction)}
        </TypographySmall>
      );
    }

    if (content.followRequest == null) {
      return (
        <TypographySmall className="mt-2 text-muted-foreground">
          {tFollow("notAvailable")}
        </TypographySmall>
      );
    }

    const { id: requestId, requesterName } = content.followRequest;

    function stopAndHandle(e: React.MouseEvent, action: FollowRequestAction) {
      e.preventDefault();
      e.stopPropagation();
      handleFollowRequestAction(requestId, action);
    }

    return (
      <span className="mt-2 flex gap-2">
        <Button
          size="sm"
          disabled={isActionPending}
          aria-label={tFollow("approvePerson", { name: requesterName })}
          onClick={(e) => stopAndHandle(e, "approved")}
        >
          {tFollow("approve")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isActionPending}
          aria-label={tCommon("actions.declinePerson", { name: requesterName })}
          onClick={(e) => stopAndHandle(e, "declined")}
        >
          {tCommon("actions.decline")}
        </Button>
      </span>
    );
  }

  const innerContent = (
    <span className="block min-w-0 w-full">
      {content.title && <TypographySmall>{content.title}</TypographySmall>}
      <TypographyP as="span" className="block text-sm">
        {content.body}
      </TypographyP>
      <TypographyMuted as="span" className="mt-1 block text-xs">
        {relativeTime}
      </TypographyMuted>
      {isFollowRequestReceived && renderFollowRequestActions()}
    </span>
  );

  const sharedClasses = cn(
    "flex items-start border-l-[3px] px-4 py-3 min-h-11 transition-colors touch-manipulation",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    notification.isRead ? "border-transparent" : "border-live bg-secondary/50",
    content.href && "cursor-pointer hover:bg-secondary",
    !content.href && !notification.isRead && "cursor-pointer",
  );

  if (content.href) {
    return (
      <Link
        href={content.href}
        className={sharedClasses}
        onClick={markAsRead}
      >
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={cn(sharedClasses, "w-full text-left")}
      aria-disabled={notification.isRead}
      onClick={markAsRead}
    >
      {innerContent}
    </button>
  );
}
