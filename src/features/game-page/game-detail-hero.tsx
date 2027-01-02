"use client";

import { GameChanges } from "@/features/game-page/game-changes";
import { GameDescription } from "@/features/game-page/game-description";
import { GameAudience } from "@/features/game/game-audience";
import { GameBelongsTo } from "@/features/game/game-belongs-to";
import { GamePlace } from "@/features/game/game-place";
import { GameRulesLine } from "@/features/game/game-rules-line";
import { GameTime } from "@/features/game/game-time";
import { GameHeroContent } from "@/features/game-page/game-hero-content";
import { Matchup } from "@/features/game/score/matchup";
import { SportBadge } from "@/features/game/sport-badge";
import { SportIcon } from "@/features/game/sport-icon";
import { Badge } from "@/components/ui/badge";
import { TypographyMuted } from "@/components/ui/typography";
import { ParticipationType } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import {
  getFormatFromMetadata,
  getSportFgClass,
  getSportWashClass,
  isBeforePlay,
} from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { cn } from "@/lib/utils";
import { Calendar } from "lucide-react";
import { useTranslations } from "next-intl";

interface GameDetailHeroProps {
  game: GameDetailFragment;
  hasNames?: boolean;
  seesChanges?: boolean;
}

export function GameDetailHero({
  game,
  hasNames = true,
  seesChanges = false,
}: GameDetailHeroProps) {
  const t = useTranslations();

  const sportFormat = getFormatFromMetadata(game.metadata);

  const gameTime = <GameTime game={game} style="hero" />;
  const isUnplayed = isBeforePlay(game.gameStatus);
  const recordedBy = game.recording?.recordedBy ?? null;
  const hasSideNames = hasNames || game.participationType === ParticipationType.TEAM;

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
        <GameBelongsTo game={game} sides={game.sides} className="text-center" />

        <div className="flex items-center justify-center gap-2">
          <SportBadge sportType={game.sportType} />
          {sportFormat != null && t.has(`sportFormats.${sportFormat}`) && (
            <Badge variant="outline" className="text-xs">
              {t(`sportFormats.${sportFormat}`)}
            </Badge>
          )}
        </div>

        {isUnplayed && hasSideNames && game.sides.length > 0 ? (
          <Matchup game={game} showTotals={false} className="max-w-full text-center text-2xl" />
        ) : null}

        {game.description ? (
          <GameDescription description={game.description} />
        ) : null}

        <GameHeroContent game={game} />

        {seesChanges ? <GameChanges game={game} /> : null}

        <GameRulesLine sportType={game.sportType} metadata={game.metadata} />

        {!isUnplayed ? (
          <TypographyMuted className="flex flex-col items-center justify-center gap-1 text-center sm:flex-row">
            <span>
              <Calendar className="mr-1 inline size-3.5" aria-hidden="true" />
              {game.recording
                ? t.rich("game.recorded.played", { time: () => gameTime })
                : gameTime}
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

        {!isUnplayed ? <GameAudience game={game} /> : null}

        <GamePlace game={game} />
      </div>
    </section>
  );
}
