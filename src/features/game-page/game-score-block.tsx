"use client";

import { CircleCheck, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { GameScore } from "@/features/game/score/game-score";
import { Matchup } from "@/features/game/score/matchup";
import { sideName } from "@/features/game/score/side-name";
import { sidesScore } from "@/features/game/score/side-scores";
import { ScoreForm } from "@/features/game-page/scoreboard/score-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { hasResult, isKnownSport } from "@/lib/constants";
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
    isKnownSport(game.sportType) &&
    (game.gameStatus === GameStatus.IN_PROGRESS ||
      game.gameStatus === GameStatus.COMPLETE);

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

  const isFinalized = game.gameStatus === GameStatus.FINALIZED;
  useEffect(() => {
    if (canEdit || !isEditing || isSaving) return;
    const frame = requestAnimationFrame(() => {
      setIsEditing(false);
      toast.add({
        title: t(
          isFinalized ? "game.live.resultsFinalizedWhileEditing" : "common.outcomes.refused",
        ),
        type: "error",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [canEdit, isFinalized, isEditing, isSaving, t]);

  function handleClose() {
    setIsEditing(false);
  }

  const sidesHint = <TypographyMuted>{t("game.scoreboard.noParticipants")}</TypographyMuted>;
  if (sides.length === 0) return sidesHint;

  const [sideA, sideB] = sides;
  const score = hasTwoSides ? sidesScore(sideA.score, sideB.score) : null;

  const scoreMissing = sides.some((side) => side.score === null);
  const showResult = hasResult(game.gameStatus);

  function renderHint(): ReactNode {
    if (sides.length === 1) return sidesHint;
    if (!showResult || !scoreMissing) return null;
    return <TypographyMuted>{t("game.scoreboard.noScoreRecorded")}</TypographyMuted>;
  }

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
            showResult={showResult}
          />
        ) : (
          <>
            {statusPill}
            <Matchup game={game} showTotals className="max-w-full text-2xl" />
            {renderHint()}
          </>
        )}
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

  const confirmedBadge = isFinalized && (
    <Badge variant="secondary">
      <CircleCheck className="h-3 w-3" aria-hidden="true" />
      {t("game.scoreboard.confirmed")}
    </Badge>
  );

  const isAnnounced = isLive && !isEditing;

  return (
    <div aria-live={isAnnounced ? "polite" : undefined} aria-atomic={isAnnounced || undefined}>
      {renderScoreArea()}
      {confirmedBadge}
    </div>
  );
}
