"use client";

import { GameDescription } from "@/components/game/game-description";
import { GameRulesLine } from "@/components/game/game-rules-line";
import { GameHeroContent } from "@/components/game/live/game-hero-content";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { SportBadge } from "@/components/game/sport-badge";
import { SportIcon } from "@/components/game/sport-icon";
import { Badge } from "@/components/ui/badge";
import { TypographyLarge, TypographyMuted } from "@/components/ui/typography";
import { GameStatus, GameVisibility } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import {
  getFormatFromMetadata,
  getSportFgClass,
  getSportWashClass,
} from "@/lib/constants";
import { formatGameDate, gameDateTimeAttr } from "@/lib/game-date";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { formatAddress } from "@/lib/location-utils";
import { cn } from "@/lib/utils";
import { Calendar, Lock, MapPin } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

interface GameDetailHeroProps {
  game: GameDetailFragment;
}

export function GameDetailHero({ game }: GameDetailHeroProps) {
  const t = useTranslations();
  const format = useFormatter();

  const sportFormat = getFormatFromMetadata(game.metadata);

  const participants = game.participants.edges.map((e) => e.node);
  const matchup =
    participants.length >= 2
      ? `${getParticipantName(participants[0], t)} ${t("profile.games.vs")} ${getParticipantName(participants[1], t)}`
      : null;

  const formattedDate = formatGameDate(format, game, "hero");
  const dateTimeAttr = gameDateTimeAttr(game);
  const recordedBy = game.recording?.recordedBy ?? null;
  const locationText = game.location ? formatAddress(game.location.address) : null;

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-3xl p-6 sm:p-8",
        getSportWashClass(game.sportType),
      )}
    >
      <SportIcon
        sportType={game.sportType}
        className={cn(
          "pointer-events-none absolute -bottom-12 -right-10 size-52 opacity-[0.09] dark:opacity-[0.12]",
          getSportFgClass(game.sportType),
        )}
      />
      <div className="relative flex flex-col items-center gap-4">
        <div className="flex items-center justify-center gap-2">
          <SportBadge sportType={game.sportType} />
          {sportFormat != null && t.has(`sportFormats.${sportFormat}`) && (
            <Badge variant="outline" className="text-xs">
              {t(`sportFormats.${sportFormat}`)}
            </Badge>
          )}
          {game.visibility !== GameVisibility.PUBLIC && (
            <Badge variant="outline" className="text-xs gap-1">
              <Lock className="size-3" aria-hidden="true" />
              {t(`game.visibility.name.${game.visibility}`)}
            </Badge>
          )}
        </div>

        {game.gameStatus === GameStatus.SCHEDULED && matchup ? (
          <TypographyLarge className="text-2xl font-bold font-heading text-pretty text-center">
            {matchup}
          </TypographyLarge>
        ) : null}

        {game.description ? (
          <GameDescription description={game.description} />
        ) : null}

        <GameHeroContent game={game} formattedDate={formattedDate} />

        <GameRulesLine sportType={game.sportType} metadata={game.metadata} />

        <div className="flex flex-wrap items-center justify-center gap-4">
          {game.gameStatus !== GameStatus.SCHEDULED ? (
            <TypographyMuted className="flex flex-col items-center justify-center gap-1 text-center sm:flex-row">
              <span>
                <Calendar className="mr-1 inline size-3.5" aria-hidden="true" />
                {game.recording ? (
                  t.rich("game.recorded.played", {
                    date: formattedDate,
                    time: (chunks) => (
                      <time dateTime={dateTimeAttr}>{chunks}</time>
                    ),
                  })
                ) : (
                  <time dateTime={dateTimeAttr}>{formattedDate}</time>
                )}
              </span>
              {recordedBy ? (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="max-w-full wrap-anywhere">
                    {t.rich("game.recorded.recordedBy", {
                      username: recordedBy.username,
                      link: (chunks) => (
                        <Link
                          href={`/user/${recordedBy.username}`}
                          className="rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {chunks}
                        </Link>
                      ),
                    })}
                  </span>
                </>
              ) : null}
            </TypographyMuted>
          ) : null}
          {locationText ? (
            <TypographyMuted className="flex items-center gap-1 min-w-0">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{locationText}</span>
            </TypographyMuted>
          ) : null}
        </div>
      </div>
    </section>
  );
}
