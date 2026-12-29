"use client";

import { GameStatus } from "@/graphql/enums.generated";
import { useViewerTimeZone } from "@/hooks/use-viewer-time-zone";
import {
  formatGameDate,
  formatViewerTime,
  gameDateTimeAttr,
  type GameDateStyle,
} from "@/lib/game-date";
import { useFormatter, useTranslations } from "next-intl";
import type { GamePlanFragment, GameTimeFragment } from "./game-time.generated";

interface GameTimeProps {
  game: (GamePlanFragment | GameTimeFragment) & { gameStatus: GameStatus };
  style: GameDateStyle;
}

export function GameTime({ game, style }: GameTimeProps) {
  const t = useTranslations("game");
  const format = useFormatter();
  const viewerTimeZone = useViewerTimeZone();
  const viewerTime =
    viewerTimeZone && game.gameStatus === GameStatus.SCHEDULED
      ? formatViewerTime(format, game, viewerTimeZone)
      : null;

  return (
    <span>
      <time dateTime={gameDateTimeAttr(game)} suppressHydrationWarning>
        {formatGameDate(format, game, style)}
      </time>
      {viewerTime ? (
        <>
          {", "}
          <span className="inline-block">{t("yourTime", { time: viewerTime })}</span>
        </>
      ) : null}
    </span>
  );
}
