"use client";

import {
  approveFollowRequest,
  declineFollowRequest,
} from "@/components/profile/follow-request-actions";
import { Button } from "@/components/ui/button";
import { TypographySmall } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import type { Translator } from "@/i18n/translator";
import { formatGameDate, type GameDateFormatter } from "@/lib/game-date";
import type { KnownNotification, Notification } from "@/lib/types/notification";
import { isKnownNotificationType } from "@/lib/types/notification";
import { cn } from "@/lib/utils";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

type FollowRequestAction = "approved" | "declined";

const HOVER_READ_DELAY_MS = 600;

interface NotificationContent {
  title: string | null;
  body: React.ReactNode;
  href: string | null;
  requesterName?: string;
  followRequestId?: string | null;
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
        requesterName: notification.requester.displayName,
        followRequestId: notification.followRequest?.id ?? null,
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
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [requestAction, setRequestAction] = useState<FollowRequestAction | null>(null);
  const [isActionPending, startActionTransition] = useTransition();

  const content = getNotificationContent(notification, tNotif, tSports, formatter);

  function handleFollowRequestAction(
    requestId: string,
    action: FollowRequestAction,
  ) {
    const execute = action === "approved" ? approveFollowRequest : declineFollowRequest;
    const errorKey = action === "approved" ? "approveError" : "declineError";

    startActionTransition(async () => {
      const result = await execute(requestId);
      if (result.success) {
        setRequestAction(action);
      } else {
        toast.add({ title: tFollow(errorKey), type: "error" });
      }
    });
  }

  const relativeTime = formatter.relativeTime(
    new Date(notification.createdDate),
    now,
  );

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (notification.isRead) return;
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
    }
    hoverTimerRef.current = setTimeout(() => {
      void onMarkAsRead(notification.id);
    }, HOVER_READ_DELAY_MS);
  }, [notification.isRead, notification.id, onMarkAsRead]);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const handleClick = useCallback(() => {
    if (!notification.isRead) {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
      void onMarkAsRead(notification.id);
    }
  }, [notification.isRead, notification.id, onMarkAsRead]);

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

    if (content.followRequestId == null) {
      return (
        <TypographySmall className="mt-2 text-muted-foreground">
          {tFollow("notAvailable")}
        </TypographySmall>
      );
    }

    const requestId = content.followRequestId;

    function stopAndHandle(e: React.MouseEvent, action: FollowRequestAction) {
      e.preventDefault();
      e.stopPropagation();
      handleFollowRequestAction(requestId, action);
    }

    return (
      <div className="mt-2 flex gap-2">
        <Button
          size="sm"
          disabled={isActionPending}
          aria-label={`${tFollow("approve")} ${content.requesterName}`}
          onClick={(e) => stopAndHandle(e, "approved")}
        >
          {tFollow("approve")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isActionPending}
          aria-label={`${tCommon("actions.decline")} ${content.requesterName}`}
          onClick={(e) => stopAndHandle(e, "declined")}
        >
          {tCommon("actions.decline")}
        </Button>
      </div>
    );
  }

  const innerContent = (
    <div className="min-w-0 w-full">
      {content.title && <TypographySmall>{content.title}</TypographySmall>}
      <p className="text-sm">{content.body}</p>
      <p className="mt-1 text-xs text-muted-foreground">{relativeTime}</p>
      {isFollowRequestReceived && renderFollowRequestActions()}
    </div>
  );

  const sharedClasses = cn(
    "flex items-start border-l-[3px] px-4 py-3 min-h-11 transition-colors touch-manipulation",
    notification.isRead ? "border-transparent" : "border-live bg-secondary/50",
    content.href && "cursor-pointer hover:bg-secondary",
    !content.href && !notification.isRead && "cursor-pointer",
  );

  if (content.href) {
    return (
      <Link
        href={content.href}
        className={sharedClasses}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
      >
        {innerContent}
      </Link>
    );
  }

  return (
    <div
      className={sharedClasses}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
    >
      {innerContent}
    </div>
  );
}
