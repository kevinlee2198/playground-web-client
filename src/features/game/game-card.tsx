"use client";

import { BreathingDot } from "@/features/game/breathing-dot";
import { CardAnswer } from "@/features/game/answers/card-answer";
import { FollowingAvatars } from "@/features/game/following-avatars";
import { GameAudience } from "@/features/game/game-audience";
import { GameBelongsTo } from "@/features/game/game-belongs-to";
import { GameTime } from "@/features/game/game-time";
import { GameScore } from "@/features/game/score/game-score";
import { Matchup } from "@/features/game/score/matchup";
import { sideName } from "@/features/game/score/side-name";
import { sidesScore } from "@/features/game/score/side-scores";
import { SportIcon } from "@/features/game/sport-icon";
import { Badge } from "@/components/ui/badge";
import { TypographyMuted } from "@/components/ui/typography";
import {
  GameInvitationStatus,
  GameStatus,
} from "@/graphql/enums.generated";
import { useNowByMinute } from "@/hooks/use-now-by-minute";
import { Link } from "@/i18n/navigation";
import {
  getFormatFromMetadata,
  getSportFgClass,
  getSportWashClass,
  hasResult,
  isKnownSport,
} from "@/lib/constants";
import { gameDateTimeAttr, isDateOnly } from "@/lib/game-date";
import { formatDistance } from "@/lib/location-detection";
import { cn } from "@/lib/utils";
import { Calendar, CircleCheck, MapPin } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { GameCardFragment } from "./game-card.generated";

interface GameCardProps {
  game: GameCardFragment;
  distance?: number | null;
  showFollowing?: boolean;
  viewerPlayed?: boolean;
  showPlace?: boolean;
}

const DOT = "\u00a0·\u00a0";
const RECENT_FINAL_MS = 7 * 24 * 60 * 60 * 1000;

export function GameCard({
  game,
  distance,
  showFollowing = false,
  viewerPlayed = false,
  showPlace = true,
}: GameCardProps) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNowByMinute();

  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const isUpcoming = game.gameStatus === GameStatus.SCHEDULED;
  const isFinal = !isLive && !isUpcoming;

  const start = gameDateTimeAttr(game);
  const age = now.getTime() - Date.parse(start);
  const isRecent = age >= 0 && age < RECENT_FINAL_MS;
  const metaDate =
    isFinal && isRecent && !isDateOnly(game) ? (
      <time dateTime={start}>{format.relativeTime(new Date(start), now)}</time>
    ) : (
      <GameTime game={game} style="card" />
    );

  const placeName = game.place?.name;
  const { city, state } = game.place?.address ?? {};
  const distanceText =
    distance != null && distance > 0 ? formatDistance(distance) : null;
  const whereabouts = [state ? `${city}, ${state}` : city, distanceText].filter(Boolean).join(DOT);
  const sportFormat = getFormatFromMetadata(game.metadata);
  const knownSport = isKnownSport(game.sportType);
  const sportFgClass = getSportFgClass(game.sportType);
  const washClass = getSportWashClass(game.sportType);

  const sportLabel = t(`sports.${game.sportType}`);
  const formatLabel = sportFormat != null ? t(`sportFormats.${sportFormat}`) : null;
  const sportFormatLabel = formatLabel ? `${sportLabel} · ${formatLabel}` : sportLabel;

  const { sides, participationType } = game;
  const hasSides = sides.length > 0;
  const score =
    isUpcoming || sides.length !== 2 ? null : sidesScore(sides[0].score, sides[1].score);
  const chipText = hasSides ? sportFormatLabel : null;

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
      <span className="block text-xs font-semibold text-muted-foreground tabular-nums">
        <span className="sr-only">{`${statusAriaLabel}, `}</span>
        <GameTime game={game} style="short" />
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
    <div className="contain-inline-size group/game-card">
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl bg-card text-card-foreground shadow-card transition-[transform,box-shadow] duration-[var(--duration-normal)] ease-[var(--ease-default)] touch-manipulation",
          "has-[>a:focus-visible]:ring-2 has-[>a:focus-visible]:ring-ring",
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

        <GameBelongsTo game={game} className="relative px-4 pt-4 sm:px-5 sm:pt-5" />

        <Link
          href={
            game.shareToken === null
              ? `/game/${game.id}`
              : `/game/${game.id}?token=${encodeURIComponent(game.shareToken)}`
          }
          className="relative block space-y-3 p-4 outline-none sm:p-5"
        >
          {showFollowing ? (
            <FollowingAvatars
              followingUsers={game.viewerFollowingUsers}
              viewerPlayed={viewerPlayed}
            />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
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
            </div>
            <div className="ml-auto max-w-36 text-right">{statusIndicator}</div>
          </div>

          {hasSides ? (
            <div
              aria-live={isLive ? "polite" : undefined}
              aria-atomic={isLive ? true : undefined}
            >
              {score ? (
                <GameScore
                  score={score}
                  nameA={sideName(sides[0], participationType, t)}
                  nameB={sideName(sides[1], participationType, t)}
                  showResult={hasResult(game.gameStatus)}
                />
              ) : (
                <Matchup game={game} showTotals={!isUpcoming} />
              )}
            </div>
          ) : (
            <p className="font-heading text-lg font-bold text-pretty wrap-anywhere">
              {sportFormatLabel || t("game.detailTitle")}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {!isUpcoming ? (
              <TypographyMuted className="flex items-center gap-1">
                <Calendar className="size-3.5" aria-hidden="true" />
                {metaDate}
              </TypographyMuted>
            ) : null}
            {showPlace && (placeName || whereabouts) ? (
              <TypographyMuted className="flex items-center gap-1 min-w-0">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="flex min-w-0">
                  {placeName ? <span className="truncate">{placeName}</span> : null}
                  {whereabouts ? (
                    <span className="max-w-full shrink-0 truncate tabular-nums">
                      {placeName ? `${DOT}${whereabouts}` : whereabouts}
                    </span>
                  ) : null}
                </span>
              </TypographyMuted>
            ) : null}
            <div className="basis-full">
              <GameAudience game={game} />
            </div>
          </div>
        </Link>

        <CardAnswer game={game} />
      </div>
    </div>
  );
}
