"use client";

import { CircleCheck, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { GameScore } from "@/components/game/score/game-score";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { sidesScore } from "@/components/game/score/side-scores";
import { ScoreForm } from "@/components/game/scoreboard/score-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TypographyLarge, TypographyMuted } from "@/components/ui/typography";
import { GameStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { hasResult, isKnownSport } from "@/lib/constants";
import type { GameDetailFragment } from "./live/game-detail-client.generated";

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

  const participants = game.participants.edges.map((e) => e.node);
  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const canEdit =
    game.canUpdate &&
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

  if (participants.length < 2) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("game.scoreboard.noParticipants")}
      </p>
    );
  }

  const [participantA, participantB] = participants;
  const score = sidesScore(participantA.score, participantB.score);

  const scoreMissing = participantA.score === null || participantB.score === null;
  const showResult = hasResult(game.gameStatus);

  function renderScoreArea(): ReactNode {
    if (isEditing) {
      return (
        <div ref={formContainerRef}>
          <ScoreForm
            key={`${participantA.id} ${participantB.id}`}
            game={game}
            participantA={participantA}
            participantB={participantB}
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
            participantA={participantA}
            participantB={participantB}
            statusPill={statusPill}
            size="lg"
            showResult={showResult}
          />
        ) : (
          <>
            {statusPill}
            <TypographyLarge className="max-w-full text-2xl font-bold font-heading text-pretty wrap-anywhere">
              {`${getParticipantName(participantA, t)} ${t("profile.games.vs")} ${getParticipantName(participantB, t)}`}
            </TypographyLarge>
            {showResult && scoreMissing ? (
              <TypographyMuted>{t("game.scoreboard.noScoreRecorded")}</TypographyMuted>
            ) : null}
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
