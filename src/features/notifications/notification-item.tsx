"use client";

import { isComing, isLeagueGame } from "@/features/game/answers/answerable-game";
import { approveFollowRequest, declineFollowRequest } from "@/features/people/actions";
import { Button } from "@/components/ui/button";
import { TypographyMuted, TypographyP, TypographySmall } from "@/components/ui/typography";
import { GameAnswer, type GameKind, type SportType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { Link } from "@/i18n/navigation";
import type { Translator } from "@/i18n/translator";
import {
  formatDay,
  formatGameDate,
  isTomorrow,
  type GameDateFormatter,
  type GamePlan,
} from "@/lib/game-date";
import { cn } from "@/lib/utils";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState } from "react";
import { ChangedGames } from "./changed-games";
import { InvitationAnswer } from "./invitation-answer";
import { membershipHref, MembershipSentence } from "./membership-sentence";
import type { NotificationEntryFragment } from "./notification-item.generated";
import { ResultNotificationBody } from "./result-notification";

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

function linkTo(href: string, onNavigate?: () => void) {
  return function renderLinkTo(chunks: React.ReactNode): React.ReactNode {
    return (
      <Link
        href={href}
        onNavigate={onNavigate}
        className="rounded-sm font-semibold underline underline-offset-2 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {chunks}
      </Link>
    );
  };
}

function focusEntryAfter(buttons: HTMLSpanElement) {
  const entry = buttons.closest("a");
  return () => {
    if (buttons.contains(document.activeElement)) queueMicrotask(() => entry?.focus());
  };
}

type Place = { answer: GameAnswer | null } | null;

function isIn(place: Place): boolean {
  return place?.answer === GameAnswer.IN;
}

function isExpected(game: { kind: GameKind | null; viewerAthlete: Place }): boolean {
  return isIn(game.viewerAthlete) || (isLeagueGame(game) && game.viewerAthlete?.answer === null);
}

function answerNow(
  { viewerAthlete }: { viewerAthlete: Place },
  tNotif: Translator<"notifications.templates">,
): string {
  return tNotif("answerNow", { answer: viewerAthlete?.answer ?? "none" });
}

function peopleInOf(
  { places, answers }: { places: number | null; answers: { count: { in: number } } },
  tCount: Translator<"game.answers.count">,
): string {
  const count = answers.count.in;
  return places === null ? tCount("in", { count }) : tCount("inOfPlaces", { count, places });
}

function getNotificationContent(
  notification: NotificationEntryFragment,
  tNotif: Translator<"notifications.templates">,
  tSports: Translator<"sports">,
  tCount: Translator<"game.answers.count">,
  format: GameDateFormatter,
  now: Date,
  closeBell?: () => void,
): NotificationContent {
  function gameAndDate(game: (GamePlan & { sportType: SportType }) | null) {
    return {
      hasGame: game ? "yes" : "no",
      sportType: game ? tSports(game.sportType) : "",
      date: game ? formatGameDate(format, game, "short") : "",
    };
  }

  switch (notification.__typename) {
    case "NewFollowerNotification":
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
    case "GameRescheduledNotification": {
      const { game, previousStartDate } = notification;
      return {
        title: tNotif("title.GameRescheduledNotification"),
        body: tNotif.rich("body.GameRescheduledNotification", {
          changed: previousStartDate ? "start" : "place",
          ...gameAndDate(game),
          asks: game && isComing(game, now) && !game.viewerAthlete?.answer ? "yes" : "no",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "GamesChangedNotification": {
      const { group, newSeries, games, season, change, toDate, cancelReason } = notification;
      const title = tNotif("title.GamesChangedNotification", { change: change ?? "none" });
      if (change) {
        const asks = games.some(
          (game) => isComing(game, now) && game.viewerAthlete?.answer === null,
        );
        return {
          title,
          body: (
            <>
              {tNotif.rich("body.seasonGamesChanged", {
                change,
                hasSeason: season ? "yes" : "no",
                seasonName: season ? `${season.league.name} · ${season.name}` : "",
                day: toDate ? formatDay(format, toDate, "line") : "",
                asks: asks ? "yes" : "no",
                hasReason: cancelReason ? "yes" : "no",
                link: linkTo(`/league/${season?.league.id}?season=${season?.id}`, closeBell),
              })}
              {cancelReason ? (
                <TypographyMuted as="span" className="mt-1 block whitespace-pre-line">
                  {cancelReason}
                </TypographyMuted>
              ) : null}
            </>
          ),
          href: null,
        };
      }
      const ofGroup = { hasGroup: group ? "yes" : "no", groupName: group?.name ?? "" };
      return {
        title,
        body: newSeries
          ? tNotif.rich("body.weeklyGameHasOtherDays", {
              ...ofGroup,
              link: linkTo(`/group/${group?.id}`),
            })
          : tNotif.rich("body.GamesChangedNotification", {
              ...ofGroup,
              count: games.length,
              link: renderLink,
            }),
        href: null,
      };
    }
    case "GameCancelledNotification": {
      const { game } = notification;
      return {
        title: tNotif("title.GameCancelledNotification"),
        body: tNotif.rich("body.GameCancelledNotification", {
          ...gameAndDate(game),
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "GameResumedNotification": {
      const { game } = notification;
      return {
        title: tNotif("title.GameResumedNotification"),
        body: tNotif.rich("body.GameResumedNotification", {
          ...gameAndDate(game),
          asks: game && isComing(game, now) ? "yes" : "no",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "GameResultReportedNotification":
    case "GameResultDisputedNotification":
    case "GameResultConfirmedNotification":
    case "GameResultReopenedNotification":
    case "GameForfeitedNotification": {
      const { __typename: kind, game } = notification;
      return {
        title: tNotif(`result.title.${kind}`),
        body: (
          <ResultNotificationBody
            notification={notification}
            gameValues={{ ...gameAndDate(game), link: renderLink }}
          />
        ),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "GameQuestionNotification": {
      const { game } = notification;
      return {
        title: tNotif("title.GameQuestionNotification"),
        body: tNotif.rich("body.GameQuestionNotification", {
          ...gameAndDate(game),
          asks: game && isComing(game, now) && !game.viewerAthlete?.answer ? "yes" : "no",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "GameReminderNotification": {
      const { game } = notification;
      return {
        title: tNotif("title.GameReminderNotification"),
        body: tNotif.rich("body.GameReminderNotification", {
          ...gameAndDate(game),
          time: game ? formatGameDate(format, game, "clock") : "",
          isTomorrow: game && isTomorrow(game, now) ? "yes" : "no",
          peopleIn: game ? tCount("in", { count: game.answers.count.in }) : "",
          asks: game && isComing(game, now) && isExpected(game) ? "yes" : "no",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "YourAnswerChangedNotification": {
      const { games, answer, changedBy } = notification;
      const wasPutIn = answer === GameAnswer.IN;
      const act = wasPutIn ? "putIn" : "takenOff";
      const isStillSo = games.every((game) => isIn(game.viewerAthlete) === wasPutIn);
      const onlyGame = games.length === 1 ? games[0] : null;
      const unnamed = onlyGame && isComing(onlyGame, now) ? "now" : "changed";
      return {
        title: tNotif("title.YourAnswerChangedNotification"),
        body: tNotif.rich("body.YourAnswerChangedNotification", {
          count: games.length,
          act: changedBy && isStillSo ? act : unnamed,
          displayName: changedBy?.displayName ?? "",
          answer: onlyGame ? answerNow(onlyGame, tNotif) : "",
          sportType: onlyGame ? tSports(onlyGame.sportType) : "",
          date: onlyGame ? formatGameDate(format, onlyGame, "short") : "",
          link: renderLink,
        }),
        href: onlyGame ? `/game/${onlyGame.id}` : null,
      };
    }
    case "PlaceFreeNotification": {
      const { game } = notification;
      return {
        title: tNotif("title.PlaceFreeNotification"),
        body: tNotif.rich("body.PlaceFreeNotification", {
          ...gameAndDate(game),
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "AthleteCannotComeNotification": {
      const { game, user } = notification;
      return {
        title: tNotif("title.AthleteCannotComeNotification"),
        body: tNotif.rich("body.AthleteCannotComeNotification", {
          hasUser: user ? "yes" : "no",
          displayName: user?.displayName ?? "",
          ...gameAndDate(game),
          isAhead: game && isComing(game, now) ? "yes" : "no",
          peopleIn: game ? peopleInOf(game, tCount) : "",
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
      return {
        title: tNotif("title.GameInvitationReceivedNotification"),
        body: tNotif.rich("body.GameInvitationReceivedNotification", {
          inviterName: inviter.displayName,
          ...gameAndDate(game),
          asks: game && isComing(game, now) && game.viewerAthlete?.answer === null ? "yes" : "no",
          link: renderLink,
        }),
        href: game ? `/game/${game.id}` : null,
      };
    }
    case "FollowRequestReceivedNotification":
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
      return {
        title: tNotif("title.FollowRequestApprovedNotification"),
        body: tNotif.rich("body.FollowRequestApprovedNotification", {
          displayName: notification.approver.displayName,
          link: renderLink,
        }),
        href: `/user/${notification.approver.username}`,
      };
    case "ReportDecidedNotification":
      return {
        title: null,
        body: tNotif("body.ReportDecidedNotification", {
          actionTaken: notification.actionTaken ? "yes" : "no",
        }),
        href: null,
      };
    case "InvitationReceivedNotification":
    case "MemberJoinedNotification":
    case "MemberRemovedNotification":
    case "NameTakenNotification":
    case "TeamPlayerJoinedNotification":
    case "TeamPlayerLeftNotification":
      return {
        title: null,
        body: <MembershipSentence notification={notification} />,
        href: membershipHref(notification),
      };
    default:
      return { title: null, body: tNotif("unknown"), href: null };
  }
}

interface NotificationItemProps {
  notification: NotificationEntryFragment;
  isNew: boolean;
  readAgain: () => void;
  closeBell?: () => void;
}

export function NotificationItem({
  notification,
  isNew,
  readAgain,
  closeBell,
}: NotificationItemProps) {
  const tNotif = useTranslations("notifications.templates");
  const tSports = useTranslations("sports");
  const tCount = useTranslations("game.answers.count");
  const tFollow = useTranslations("follow.requests");
  const tCommon = useTranslations("common");
  const formatter = useFormatter();
  const now = useNow();
  const [requestAction, setRequestAction] = useState<FollowRequestAction | null>(null);
  const [isActionPending, send] = useChange();

  const content = getNotificationContent(
    notification,
    tNotif,
    tSports,
    tCount,
    formatter,
    now,
    closeBell,
  );

  function handleFollowRequestAction(
    requestId: string,
    action: FollowRequestAction,
  ) {
    const handlers = { worked: () => setRequestAction(action), readAgain };
    if (action === "approved") {
      send((owner) => approveFollowRequest(owner, requestId), handlers);
    } else {
      send((owner) => declineFollowRequest(owner, requestId), handlers);
    }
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
          {tFollow("noLongerPending")}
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
      <span ref={focusEntryAfter} className="mt-2 flex gap-2">
        <Button
          size="sm"
          disabled={isActionPending}
          focusableWhenDisabled
          aria-label={tFollow("approvePerson", { name: requesterName })}
          onClick={(e) => stopAndHandle(e, "approved")}
        >
          {tFollow("approve")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isActionPending}
          focusableWhenDisabled
          aria-label={tCommon("actions.declinePerson", { name: requesterName })}
          onClick={(e) => stopAndHandle(e, "declined")}
        >
          {tCommon("actions.decline")}
        </Button>
      </span>
    );
  }

  const innerContent = (
    <div className="min-w-0 w-full">
      {isNew && (
        <TypographyMuted as="span" className="sr-only">
          {tCommon("labels.new")}
        </TypographyMuted>
      )}
      {content.title && <TypographySmall>{content.title}</TypographySmall>}
      <TypographyP as="span" className="block text-sm wrap-anywhere">
        {content.body}
      </TypographyP>
      {notification.__typename === "GamesChangedNotification" ? (
        <ChangedGames games={notification.games} />
      ) : null}
      {notification.__typename === "YourAnswerChangedNotification" &&
      notification.games.length > 1 ? (
        <ChangedGames
          games={notification.games}
          noteFor={(game) => (isComing(game, now) ? answerNow(game, tNotif) : null)}
        />
      ) : null}
      <TypographyMuted as="span" className="mt-1 block text-xs">
        {relativeTime}
      </TypographyMuted>
      {isFollowRequestReceived && renderFollowRequestActions()}
      {notification.__typename === "InvitationReceivedNotification" ? (
        <InvitationAnswer notification={notification} readAgain={readAgain} />
      ) : null}
    </div>
  );

  const sharedClasses = cn(
    "flex items-start border-l-[3px] px-4 py-3 min-h-11",
    isNew ? "border-live bg-secondary/50" : "border-transparent",
  );

  if (!content.href) return <div className={sharedClasses}>{innerContent}</div>;

  return (
    <Link
      href={content.href}
      className={cn(
        sharedClasses,
        "cursor-pointer transition-colors touch-manipulation hover:bg-secondary",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
      )}
    >
      {innerContent}
    </Link>
  );
}
