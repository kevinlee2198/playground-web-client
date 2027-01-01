"use client";

import { useTranslations } from "next-intl";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { GameScore } from "@/features/game/score/game-score";
import { Matchup } from "@/features/game/score/matchup";
import { ResultSentence } from "@/features/game/score/result-sentence";
import {
  hasSettledLeagueResult,
  isForfeit,
  scoreOutcome,
} from "@/features/game/score/result-words";
import { sideName } from "@/features/game/score/side-name";
import { sidesScore } from "@/features/game/score/side-scores";
import { ResultButtons } from "@/features/game-page/result-buttons";
import { ResultDialogs, type ResultQuestion } from "@/features/game-page/result-dialogs";
import {
  canEnterScore,
  draftSettings,
  isObjecting,
} from "@/features/game-page/scoreboard/score-entry";
import { ScoreForm } from "@/features/game-page/scoreboard/score-form";
import { WaitingScore } from "@/features/game-page/waiting-score";
import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { isBeforePlay } from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";

interface GameScoreBlockProps {
  game: GameDetailFragment;
  statusPill: ReactNode;
}

export function GameScoreBlock({ game, statusPill }: GameScoreBlockProps) {
  const t = useTranslations();
  const [isEditing, setIsEditing] = useState(false);
  const [question, setQuestion] = useState<ResultQuestion | null>(null);
  const scoreChange = useChange();
  const [isSaving] = scoreChange;
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const questionOpenerRef = useRef<HTMLElement>(null);
  const formContainerRef = useRef<HTMLDivElement>(null);

  const { sides } = game;
  const isUnplayed = isBeforePlay(game.gameStatus);
  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const canEdit = canEnterScore(game);

  const canAsk = {
    whoWon: isEditing && game.canRecordWithoutScore,
    objection: isEditing && isObjecting(game),
    reopen: game.canReopenResult,
  };
  if (question && !canAsk[question]) setQuestion(null);

  const wasEditingRef = useRef(false);
  useEffect(() => {
    if (isEditing) {
      requestAnimationFrame(() => {
        const form = formContainerRef.current;
        const input = form?.querySelector<HTMLInputElement>("[data-slot=card]:last-child input");
        (input ?? form?.querySelector("input"))?.focus();
      });
    } else if (wasEditingRef.current) {
      (editButtonRef.current ?? document.getElementById("game-status"))?.focus();
    }
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  const isSettled = hasSettledLeagueResult(game);
  useEffect(() => {
    if (canEdit || !isEditing || isSaving) return;
    const frame = requestAnimationFrame(() => {
      setIsEditing(false);
      toast.add({
        title: t(
          isSettled ? "game.live.resultsFinalizedWhileEditing" : "common.outcomes.refused",
        ),
        type: "error",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [canEdit, isSettled, isEditing, isSaving, t]);

  function handleClose() {
    setIsEditing(false);
  }

  function ask(next: ResultQuestion, event: MouseEvent<HTMLElement>) {
    questionOpenerRef.current = event.currentTarget;
    setQuestion(next);
  }

  function handleAnswered() {
    setQuestion(null);
    setIsEditing(false);
  }

  const sidesHint = <TypographyMuted>{t("game.scoreboard.noParticipants")}</TypographyMuted>;
  if (sides.length === 0) return isUnplayed ? null : sidesHint;

  const [sideA, sideB] = sides;
  const hasTwoSides = sides.length === 2;
  const showsTotals = !isForfeit(game);
  const score = hasTwoSides && showsTotals ? sidesScore(sideA.score, sideB.score) : null;

  function renderScore(): ReactNode {
    return (
      <>
        {score ? (
          <div className="w-full">
            <GameScore
              score={score}
              nameA={sideName(sideA, game.participationType, t)}
              nameB={sideName(sideB, game.participationType, t)}
              statusPill={statusPill}
              size="lg"
              outcome={scoreOutcome(game)}
            />
          </div>
        ) : (
          <>
            {statusPill}
            <Matchup game={game} showTotals={showsTotals} className="max-w-full text-2xl" />
            {sides.length === 1 ? sidesHint : null}
          </>
        )}
        <ResultSentence
          game={game}
          nameOf={(side) => sideName(side, game.participationType, t)}
          className="text-base"
        />
        <WaitingScore game={game} />
      </>
    );
  }

  function renderOtherAnswer(answers: ResultQuestion, label: string): ReactNode {
    return (
      <Button
        type="button"
        variant="ghost"
        className="mr-auto min-h-11"
        onClick={(event) => ask(answers, event)}
        disabled={isSaving}
      >
        {label}
      </Button>
    );
  }

  const isAnnounced = isLive && !isEditing;

  return (
    <div aria-live={isAnnounced ? "polite" : undefined} aria-atomic={isAnnounced || undefined}>
      {isEditing && hasTwoSides ? (
        <div ref={formContainerRef}>
          <ScoreForm
            key={`${sideA.id} ${sideB.id} ${draftSettings(game).kind}`}
            game={game}
            sideA={sideA}
            sideB={sideB}
            change={scoreChange}
            onClose={handleClose}
          >
            {canAsk.whoWon ? renderOtherAnswer("whoWon", t("game.result.nobodyCounted")) : null}
            {canAsk.objection ? renderOtherAnswer("objection", t("game.result.justWrong")) : null}
          </ScoreForm>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          {isUnplayed ? null : renderScore()}
          <ResultButtons
            game={game}
            editButtonRef={editButtonRef}
            onEdit={() => setIsEditing(true)}
            onReopen={(event) => ask("reopen", event)}
          />
        </div>
      )}
      <ResultDialogs
        game={game}
        question={question}
        onClose={() => setQuestion(null)}
        onDone={handleAnswered}
        finalFocus={() =>
          questionOpenerRef.current?.isConnected === false
            ? (editButtonRef.current ??
              document.getElementById("game-status") ??
              formContainerRef.current?.querySelector("input") ??
              null)
            : null
        }
      />
    </div>
  );
}
