"use client";

import { BreathingDot } from "@/features/game/breathing-dot";
import { GameScoreBlock } from "@/features/game-page/game-score-block";
import { GAME_STATUS_ID } from "@/features/game-page/game-status";
import { GameAudience } from "@/features/game/game-audience";
import { GameTime } from "@/features/game/game-time";
import { useIsComing } from "@/features/game/answers/answerable-game";
import { statusWords } from "@/features/game/score/result-words";
import { Badge } from "@/components/ui/badge";
import { TypographyLarge, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import { GameStatusBadgeVariant, isBeforePlay } from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

interface GameHeroContentProps {
  game: GameDetailFragment;
}

export function GameHeroContent({ game }: GameHeroContentProps) {
  const t = useTranslations();

  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const isUnplayed = isBeforePlay(game.gameStatus);
  const isComing = useIsComing(game);
  const isLate = game.gameStatus === GameStatus.SCHEDULED && !isComing;
  const badgeVariant = GameStatusBadgeVariant[game.gameStatus];

  const { word, spoken } = statusWords(game, t);
  const statusPill = word && !isLate ? (
    <Badge
      id={GAME_STATUS_ID}
      tabIndex={-1}
      variant={badgeVariant}
      aria-label={spoken}
      className={cn(
        "text-xs max-[359px]:h-auto max-[359px]:max-w-24 max-[359px]:text-center max-[359px]:whitespace-normal",
        isLive && "bg-live text-live-foreground gap-1.5",
      )}
    >
      {isLive ? <BreathingDot className="size-1.5" /> : null}
      {word}
    </Badge>
  ) : null;

  return (
    <div
      className={cn(
        "max-w-full",
        isLive && "rounded-2xl ring-1 ring-live/12 bg-secondary/80 p-4",
      )}
    >
      {isUnplayed ? (
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <TypographyMuted>{t("game.detail.hero.scheduled")}</TypographyMuted>
          <TypographyLarge className="text-2xl font-bold font-heading">
            <span id={isLate ? GAME_STATUS_ID : undefined} tabIndex={isLate ? -1 : undefined}>
              <GameTime game={game} style="hero" />
            </span>
          </TypographyLarge>
          <GameAudience game={game} />
          {statusPill}
          {game.cancelNote ? (
            <TypographyP className="max-w-prose whitespace-pre-line text-pretty wrap-anywhere">
              {game.cancelNote}
            </TypographyP>
          ) : null}
        </div>
      ) : null}
      <GameScoreBlock game={game} statusPill={isUnplayed ? null : statusPill} />
    </div>
  );
}
