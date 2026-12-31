"use client";

import { Button } from "@/components/ui/button";
import { AnswerButtons } from "@/features/game/answers/answer-buttons";
import { AnswerCount } from "@/features/game/answers/answer-count";
import { AnswerQuestion } from "@/features/game/answers/answer-question";
import { isFull, isLeagueGame } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { GameAnswer, GameStatus } from "@/graphql/enums.generated";
import { useRouter } from "@/i18n/navigation";
import { signInWithKeycloak } from "@/lib/auth-client";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";
import { BringSomebody } from "./bring-somebody";

interface AnswerPanelProps {
  game: GameDetailFragment;
  isComing: boolean;
  isSignedIn: boolean;
}

export function AnswerPanel({ game, isComing, isSignedIn }: AnswerPanelProps) {
  const t = useTranslations("game.answers");
  const router = useRouter();
  const wasComing = useRef(isComing);

  const onStartPassed = useEffectEvent(() => {
    if (game.gameStatus === GameStatus.SCHEDULED) router.refresh();
  });

  useEffect(() => {
    if (wasComing.current && !isComing) onStartPassed();
    wasComing.current = isComing;
  }, [isComing]);

  if (!isComing) return null;

  const { count, waitingCount } = game.answers;
  const answer = game.viewerAthlete?.answer;
  const mayAnswer =
    game.canAnswer || answer === GameAnswer.IN || answer === GameAnswer.WAITING;
  const mayBring =
    !isLeagueGame(game) && (game.canBringGuest || (game.canAddParticipants && !isFull(game)));

  function renderAnswer() {
    if (!mayAnswer) return null;
    return isSignedIn ? (
      <AnswerButtons game={game} onAnswered={() => router.refresh()} />
    ) : (
      <Button onClick={signInWithKeycloak} className="min-h-11 w-full px-4 sm:w-auto">
        {t("signIn")}
      </Button>
    );
  }

  return (
    <section
      aria-label={t("question")}
      className="mt-4 space-y-3 rounded-2xl bg-card p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        {mayAnswer ? <AnswerQuestion game={game} as="h2" /> : null}
        <AnswerCount count={count} places={game.places} waitingCount={waitingCount} />
      </div>
      {renderAnswer()}
      {isSignedIn ? <BringSomebody game={game} isOffered={mayBring} /> : null}
    </section>
  );
}
