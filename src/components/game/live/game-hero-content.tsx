"use client";

import { BreathingDot } from "@/components/game/breathing-dot";
import { GameScoreBlock } from "@/components/game/game-score-block";
import { GameTime } from "@/components/game/game-time";
import { Badge } from "@/components/ui/badge";
import { TypographyLarge, TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import { GameStatusBadgeVariant } from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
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

  if (game.gameStatus === GameStatus.SCHEDULED) {
    return (
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <TypographyMuted>{t("game.detail.hero.scheduled")}</TypographyMuted>
        <TypographyLarge className="text-2xl font-bold font-heading">
          <GameTime game={game} style="hero" />
        </TypographyLarge>
        {statusPill}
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
