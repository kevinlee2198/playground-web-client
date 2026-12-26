"use client";

import { BreathingDot } from "@/components/game/breathing-dot";
import { FollowingAvatars } from "@/components/game/following-avatars";
import { GameScore } from "@/components/game/score/game-score";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { sidesScore } from "@/components/game/score/side-scores";
import { SportIcon } from "@/components/game/sport-icon";
import { Badge } from "@/components/ui/badge";
import { TypographyMuted } from "@/components/ui/typography";
import {
  GameInvitationStatus,
  GameStatus,
  GameVisibility,
} from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import {
  getFormatFromMetadata,
  getSportFgClass,
  getSportWashClass,
  hasResult,
  isKnownSport,
} from "@/lib/constants";
import { formatGameDate, gameDateTimeAttr, isDateOnly } from "@/lib/game-date";
import { formatDistance } from "@/lib/location-detection";
import { cn } from "@/lib/utils";
import { Calendar, CircleCheck, Lock, MapPin } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { GameCardFragment } from "./game-card.generated";

function getLocationText({
  address: { city, state, country },
}: NonNullable<GameCardFragment["location"]>): string {
  if (city) return state ? `${city}, ${state}` : city;
  if (state) return `${state}, ${country}`;
  return country;
}

interface GameCardProps {
  game: GameCardFragment;
  distance?: number | null;
  showFollowing?: boolean;
  viewerPlayed?: boolean;
}

const RECENT_FINAL_MS = 7 * 24 * 60 * 60 * 1000;

export function GameCard({
  game,
  distance,
  showFollowing = false,
  viewerPlayed = false,
}: GameCardProps) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNow();

  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const isUpcoming = game.gameStatus === GameStatus.SCHEDULED;
  const isFinal = !isLive && !isUpcoming;

  const startDate = new Date(game.startDate);
  const isRecent = now.getTime() - startDate.getTime() < RECENT_FINAL_MS;
  const metaDate =
    isFinal && isRecent && !isDateOnly(game)
      ? format.relativeTime(startDate, now)
      : formatGameDate(format, game, "card");
  const shortDate = formatGameDate(format, game, "short");
  const dateTimeAttr = gameDateTimeAttr(game);

  const participants = game.participants.edges.map((e) => e.node);
  const locationText = game.location ? getLocationText(game.location) : null;
  const distanceText =
    distance != null && distance > 0 ? formatDistance(distance) : null;
  const sportFormat = getFormatFromMetadata(game.metadata);
  const knownSport = isKnownSport(game.sportType);
  const sportFgClass = getSportFgClass(game.sportType);
  const washClass = getSportWashClass(game.sportType);

  const sportLabel = t(`sports.${game.sportType}`);
  const formatLabel = sportFormat != null ? t(`sportFormats.${sportFormat}`) : null;
  const sportFormatLabel = formatLabel ? `${sportLabel} · ${formatLabel}` : sportLabel;

  const score =
    isUpcoming || participants.length < 2
      ? null
      : sidesScore(participants[0].score, participants[1].score);
  const participantsDisplay = participants.length >= 2
    ? `${getParticipantName(participants[0], t)} ${t("profile.games.vs")} ${getParticipantName(participants[1], t)}`
    : null;
  const headline = participantsDisplay ?? (sportFormatLabel || t("game.detailTitle"));
  const chipText = headline === sportFormatLabel ? null : sportFormatLabel;

  const statusAriaLabel =
    t(`game.statusAriaLabel.${game.gameStatus}`) || undefined;
  let statusIndicator: ReactNode;
  if (isLive) {
    statusIndicator = (
      <Badge
        aria-label={statusAriaLabel}
        className="text-xs bg-live text-live-foreground gap-1.5"
      >
        <BreathingDot className="size-1.5" />
        {t(`game.status.${game.gameStatus}`)}
      </Badge>
    );
  } else if (isUpcoming) {
    statusIndicator = (
      <span
        aria-label={t("game.notYetStarted", { date: shortDate })}
        className="text-xs font-semibold text-muted-foreground tabular-nums"
      >
        <time dateTime={dateTimeAttr}>{shortDate}</time>
      </span>
    );
  } else {
    statusIndicator = (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <span
          role={statusAriaLabel ? "img" : undefined}
          aria-label={statusAriaLabel}
          className="font-heading text-xs font-bold uppercase tracking-wider"
        >
          {t(`game.status.${game.gameStatus}`)}
        </span>
        {game.gameStatus === GameStatus.FINALIZED ? (
          <CircleCheck
            role="img"
            aria-label={t("game.scoreboard.confirmed")}
            className="size-3"
          />
        ) : null}
      </span>
    );
  }

  return (
    <Link href={`/game/${game.id}`} className="block group/game-card">
      <article
        className={cn(
          "relative overflow-hidden rounded-2xl bg-card text-card-foreground shadow-card transition-[transform,box-shadow] duration-[var(--duration-normal)] ease-[var(--ease-default)] touch-manipulation",
          "group-hover/game-card:-translate-y-0.5 group-hover/game-card:shadow-card-hover",
          washClass,
          isLive ? "border-2 border-live shadow-card-hover" : "border border-border",
        )}
      >
        {isLive ? (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 animate-wash-pulse",
              washClass,
            )}
          />
        ) : null}

        <SportIcon
          sportType={game.sportType}
          className={cn(
            "pointer-events-none absolute -bottom-7 -right-6 size-36 opacity-[0.09] dark:opacity-[0.12]",
            sportFgClass,
          )}
        />

        <div className="relative space-y-3 p-4 sm:p-5">
          {showFollowing ? (
            <FollowingAvatars
              followingUsers={game.viewerFollowingUsers}
              viewerPlayed={viewerPlayed}
            />
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {knownSport ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 font-heading text-xs font-bold uppercase tracking-wider",
                    sportFgClass,
                  )}
                >
                  <SportIcon sportType={game.sportType} size="sm" />
                  {chipText ? <span className="truncate">{chipText}</span> : null}
                </span>
              ) : null}
              {game.viewerInvitation?.status === GameInvitationStatus.PENDING && (
                <Badge variant="secondary" className="text-xs shrink-0">
                  {t("invitations.invited")}
                </Badge>
              )}
              {game.visibility !== GameVisibility.PUBLIC && (
                <Badge variant="outline" className="text-xs gap-1 shrink-0">
                  <Lock className="size-3" aria-hidden="true" />
                  {t(`game.visibility.name.${game.visibility}`)}
                </Badge>
              )}
            </div>
            <div className="shrink-0">{statusIndicator}</div>
          </div>

          {score ? (
            <div
              aria-live={isLive ? "polite" : undefined}
              aria-atomic={isLive ? true : undefined}
            >
              <GameScore
                score={score}
                participantA={participants[0]}
                participantB={participants[1]}
                showResult={hasResult(game.gameStatus)}
              />
            </div>
          ) : (
            <p className="font-heading text-lg font-bold text-pretty">
              {headline}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {!isUpcoming ? (
              <TypographyMuted className="flex items-center gap-1">
                <Calendar className="size-3.5" aria-hidden="true" />
                <time dateTime={dateTimeAttr}>{metaDate}</time>
              </TypographyMuted>
            ) : null}
            {locationText || distanceText ? (
              <TypographyMuted className="flex items-center gap-1 min-w-0">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {locationText && distanceText
                    ? <>{locationText}{" · "}<span className="tabular-nums">{distanceText}</span></>
                    : locationText ?? <span className="tabular-nums">{distanceText}</span>}
                </span>
              </TypographyMuted>
            ) : null}
          </div>
        </div>
      </article>
    </Link>
  );
}
