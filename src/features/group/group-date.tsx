"use client";

import { ShareText } from "@/components/playground/share-text";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button-variants";
import { TypographyH2, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { AnswerButtons, type AnsweredGame } from "@/features/game/answers/answer-buttons";
import { AnswerCount } from "@/features/game/answers/answer-count";
import { isFull, useIsComing } from "@/features/game/answers/answerable-game";
import { gamePath } from "@/features/game/game-link";
import { GamePlace } from "@/features/game/game-place";
import { GameTime } from "@/features/game/game-time";
import { GameStatus, type SportType } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import { formatGameDate } from "@/lib/game-date";
import { cn } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import type { GroupDateFragment } from "./group-date.generated";

interface GroupDateProps {
  game: GroupDateFragment;
  sportOfGroup: SportType | null;
  onAnswered: (game: AnsweredGame) => void;
}

export function GroupDate({ game, sportOfGroup, onAnswered }: GroupDateProps) {
  const t = useTranslations();
  const format = useFormatter();
  const isComing = useIsComing(game);
  const [answered, setAnswered] = useState<AnsweredGame>(game);
  const latest = answered.revision > game.revision ? answered : game;
  const { places, answers } = latest;

  function textToShare() {
    const when = formatGameDate(format, game, "hero");
    const count = answers.count.in;
    if (places === null) return t("groups.share.noLimit", { when, count });
    if (isFull(latest)) return t("groups.share.full", { when, count });
    return t("groups.share.placesLeft", { when, count, places, left: places - count });
  }

  return (
    <div className="space-y-3 rounded-2xl border bg-card p-4 text-card-foreground shadow-card sm:p-5">
      <div className="space-y-1">
        {game.sportType === sportOfGroup ? null : (
          <TypographyMuted>{t(`sports.${game.sportType}`)}</TypographyMuted>
        )}
        <TypographyH2 className="border-b-0 pb-0 text-lg">
          <GameTime game={game} style="hero" />
        </TypographyH2>
        <GamePlace game={game} className="items-start text-left" />
      </div>

      {game.gameStatus === GameStatus.CANCELLED ? (
        <div className="space-y-2">
          <Badge variant="secondary">{t(`game.status.${game.gameStatus}`)}</Badge>
          {game.cancelNote ? (
            <TypographyP className="whitespace-pre-line text-pretty wrap-anywhere">
              {game.cancelNote}
            </TypographyP>
          ) : null}
        </div>
      ) : null}

      {isComing ? (
        <>
          <AnswerCount
            count={answers.count}
            places={places}
            waitingCount={answers.waitingCount}
          />
          <AnswerButtons
            game={latest}
            onAnswered={(answeredGame) => {
              setAnswered(answeredGame);
              onAnswered(answeredGame);
            }}
          />
        </>
      ) : null}

      <div className="-mx-2.5 flex flex-wrap items-center justify-between">
        <Link href={gamePath(game)} className={cn(buttonVariants({ variant: "ghost" }), "min-h-11")}>
          {t("groups.whoIsIn")}
        </Link>
        {isComing ? <ShareText text={textToShare()} path={gamePath(game)} /> : null}
      </div>
    </div>
  );
}
