"use client";

import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { AnswerButtons } from "@/features/game/answers/answer-buttons";
import { isFull, useIsComing } from "@/features/game/answers/answerable-game";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import { gamePath } from "@/features/game/game-link";
import { gameName } from "@/features/game/game-name";
import { GameTime } from "@/features/game/game-time";
import { statusWords } from "@/features/game/score/result-words";
import { GameAnswer, GameStatus } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useId } from "react";

interface NextGameLineProps {
  game: GameCardFragment;
  onAnswered: () => void;
}

export function NextGameLine({ game, onAnswered }: NextGameLineProps) {
  const t = useTranslations();
  const linkId = useId();
  const isComing = useIsComing(game);

  const answer = game.viewerAthlete?.answer ?? null;
  const isInLine = answer === GameAnswer.WAITING && isFull(game);
  const isAsking = isComing && answer !== GameAnswer.IN && !isInLine;

  let word: string | null = null;
  if (game.gameStatus !== GameStatus.SCHEDULED) word = statusWords(game, t).word;
  else if (answer === GameAnswer.IN) word = t("game.answers.lists.in");
  else if (isInLine) word = t("game.answers.onWaitingList");

  return (
    <div className="rounded-xl border bg-card text-card-foreground">
      <Link
        id={linkId}
        href={gamePath(game)}
        className="flex min-h-11 touch-manipulation flex-wrap items-center gap-x-3 gap-y-1 rounded-xl p-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <TypographyMuted className="tabular-nums">
          <GameTime game={game} style="line" />
        </TypographyMuted>
        <TypographySmall as="p" className="min-w-24 flex-1 leading-snug text-pretty wrap-anywhere">
          {gameName(game, t)}
        </TypographySmall>
        {word ? <TypographySmall>{word}</TypographySmall> : null}
      </Link>
      {isAsking ? (
        <div role="group" aria-labelledby={linkId} className="px-3 pb-3">
          <AnswerButtons game={game} onAnswered={onAnswered} />
        </div>
      ) : null}
    </div>
  );
}
