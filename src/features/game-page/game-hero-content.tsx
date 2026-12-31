"use client";

import { BreathingDot } from "@/features/game/breathing-dot";
import { GameScoreBlock } from "@/features/game-page/game-score-block";
import { GameAudience } from "@/features/game/game-audience";
import { GameTime } from "@/features/game/game-time";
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
  const badgeVariant = GameStatusBadgeVariant[game.gameStatus];

  const statusPill = t.has(`game.status.${game.gameStatus}`) ? (
    <Badge
      id="game-status"
      tabIndex={-1}
      variant={badgeVariant}
      aria-label={
        t(`game.statusAriaLabel.${game.gameStatus}`) || undefined
      }
      className={cn("text-xs", isLive && "bg-live text-live-foreground gap-1.5")}
    >
      {isLive ? <BreathingDot className="size-1.5" /> : null}
      {t(`game.status.${game.gameStatus}`)}
    </Badge>
  ) : null;

  if (isBeforePlay(game.gameStatus)) {
    return (
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <TypographyMuted>{t("game.detail.hero.scheduled")}</TypographyMuted>
        <TypographyLarge className="text-2xl font-bold font-heading">
          <GameTime game={game} style="hero" />
        </TypographyLarge>
        <GameAudience game={game} />
        {statusPill}
        {game.cancelNote ? (
          <TypographyP className="max-w-prose whitespace-pre-line text-pretty wrap-anywhere">
            {game.cancelNote}
          </TypographyP>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "max-w-full",
        isLive && "rounded-2xl ring-1 ring-live/12 bg-secondary/80 p-4",
      )}
    >
      <GameScoreBlock game={game} statusPill={statusPill} />
    </div>
  );
}
