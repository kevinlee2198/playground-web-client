"use client";

import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
import { ScoreForm } from "@/features/game-page/scoreboard/score-form";
import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { isKnownSport } from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";

interface GameScoreBlockProps {
  game: GameDetailFragment;
  statusPill: ReactNode;
}

export function GameScoreBlock({ game, statusPill }: GameScoreBlockProps) {
  const t = useTranslations();
  const [isEditing, setIsEditing] = useState(false);
  const scoreChange = useChange();
  const [isSaving] = scoreChange;
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const formContainerRef = useRef<HTMLDivElement>(null);

  const { sides } = game;
  const hasTwoSides = sides.length === 2;
  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const canEdit =
    game.canEnterResult &&
    hasTwoSides &&
    isKnownSport(game.sportType);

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

  const isButtonFocusedRef = useRef(false);
  useEffect(() => {
    if (canEdit || !isButtonFocusedRef.current) return;
    isButtonFocusedRef.current = false;
    document.getElementById("game-status")?.focus();
  }, [canEdit]);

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

  const sidesHint = <TypographyMuted>{t("game.scoreboard.noParticipants")}</TypographyMuted>;
  if (sides.length === 0) return sidesHint;

  const [sideA, sideB] = sides;
  const showsTotals = !isForfeit(game);
  const score = hasTwoSides && showsTotals ? sidesScore(sideA.score, sideB.score) : null;

  const scoreMissing = sides.some((side) => side.score === null);

  function renderScoreArea(): ReactNode {
    if (isEditing && hasTwoSides) {
      return (
        <div ref={formContainerRef}>
          <ScoreForm
            key={`${sideA.id} ${sideB.id}`}
            game={game}
            sideA={sideA}
            sideB={sideB}
            change={scoreChange}
            onClose={handleClose}
          />
        </div>
      );
    }
    return (
      <div className={score ? undefined : "flex flex-col items-center gap-2 text-center"}>
        {score ? (
          <GameScore
            score={score}
            nameA={sideName(sideA, game.participationType, t)}
            nameB={sideName(sideB, game.participationType, t)}
            statusPill={statusPill}
            size="lg"
            outcome={scoreOutcome(game)}
          />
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
        {canEdit ? (
          <Button
            ref={editButtonRef}
            variant={scoreMissing ? "outline" : "ghost"}
            size={scoreMissing ? "default" : "icon"}
            className="min-h-11 min-w-11"
            aria-label={scoreMissing ? undefined : t("game.scoreboard.edit")}
            onClick={() => setIsEditing(true)}
            onFocus={() => (isButtonFocusedRef.current = true)}
            onBlur={() => (isButtonFocusedRef.current = false)}
          >
            {scoreMissing ? t("game.scoreboard.addScore") : <Pencil className="h-4 w-4" />}
          </Button>
        ) : null}
      </div>
    );
  }

  const isAnnounced = isLive && !isEditing;

  return (
    <div aria-live={isAnnounced ? "polite" : undefined} aria-atomic={isAnnounced || undefined}>
      {renderScoreArea()}
    </div>
  );
}
