"use client";

import { Lock, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { GameScore } from "@/components/game/score/game-score";
import { getParticipantName } from "@/components/game/score/participant-utils";
import { BaseballScoreForm } from "@/components/game/scoreboard/baseball-score-form";
import { BasketballScoreForm } from "@/components/game/scoreboard/basketball-score-form";
import { FootballScoreForm } from "@/components/game/scoreboard/football-score-form";
import { PickleballScoreForm } from "@/components/game/scoreboard/pickleball-score-form";
import { TennisScoreForm } from "@/components/game/scoreboard/tennis-score-form";
import { VolleyballScoreForm } from "@/components/game/scoreboard/volleyball-score-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GameStatus, SportType } from "@/lib/constants";
import type { GameDetail } from "@/lib/types/game";

interface GameScoreBlockProps {
  game: GameDetail;
  statusPill: ReactNode;
}

export function GameScoreBlock({ game, statusPill }: GameScoreBlockProps) {
  const t = useTranslations();
  const [isEditing, setIsEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const formContainerRef = useRef<HTMLDivElement>(null);

  const participants = game.participants.edges.map((e) => e.node);
  const isLive = game.gameStatus === GameStatus.IN_PROGRESS;
  const canEdit =
    game.viewerCan.update &&
    (game.gameStatus === GameStatus.IN_PROGRESS ||
      game.gameStatus === GameStatus.COMPLETE);

  useEffect(() => {
    if (isEditing) {
      requestAnimationFrame(() => {
        formContainerRef.current?.querySelector<HTMLElement>("input")?.focus();
      });
    }
  }, [isEditing]);

  const prevGameStatusRef = useRef(game.gameStatus);
  useEffect(() => {
    const prevStatus = prevGameStatusRef.current;
    prevGameStatusRef.current = game.gameStatus;
    if (prevStatus !== GameStatus.FINALIZED && game.gameStatus === GameStatus.FINALIZED && isEditing) {
      requestAnimationFrame(() => {
        setIsEditing(false);
        toast.add({ title: t("game.live.resultsFinalizedWhileEditing"), type: "error" });
        editButtonRef.current?.focus();
      });
    }
  });

  function handleClose() {
    setIsEditing(false);
    requestAnimationFrame(() => editButtonRef.current?.focus());
  }

  if (participants.length < 2) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("game.scoreboard.noParticipants")}
      </p>
    );
  }

  const [participantA, participantB] = participants;
  const unnamedTeam = t("leagues.team.unnamed");
  const formerPlayer = t("game.participants.formerPlayer");
  const nameA = getParticipantName(participantA, unnamedTeam, formerPlayer);
  const nameB = getParticipantName(participantB, unnamedTeam, formerPlayer);

  function renderScoreForm(): ReactNode {
    switch (game.sportType) {
      case SportType.BASEBALL:
        return (
          <BaseballScoreForm
            sportType={SportType.BASEBALL}
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.BASKETBALL:
        return (
          <BasketballScoreForm
            sportType={SportType.BASKETBALL}
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.FOOTBALL:
        return (
          <FootballScoreForm
            sportType={SportType.FOOTBALL}
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.TENNIS:
        return (
          <TennisScoreForm
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            bestOf={
              game.metadata.__typename === "TennisGameMetadata"
                ? game.metadata.tennisBestOf
                : 3
            }
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.PICKLEBALL:
        return (
          <PickleballScoreForm
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            bestOf={
              game.metadata.__typename === "PickleballGameMetadata" &&
              game.metadata.pickleballBestOf != null
                ? game.metadata.pickleballBestOf
                : 3
            }
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.VOLLEYBALL:
        return (
          <VolleyballScoreForm
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            bestOf={
              game.metadata.__typename === "VolleyballGameMetadata" &&
              game.metadata.volleyballBestOf != null
                ? game.metadata.volleyballBestOf
                : 5
            }
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      default:
        return null;
    }
  }

  const scoreArea = isEditing ? (
    <div ref={formContainerRef}>{renderScoreForm()}</div>
  ) : (
    <>
      <GameScore
        sportType={game.sportType}
        participants={participants}
        statusPill={statusPill}
        size="lg"
        showWinner={!isLive}
      />
      {canEdit && (
        <Button
          ref={editButtonRef}
          variant="ghost"
          size="icon"
          className="min-h-11 min-w-11"
          aria-label={t("game.scoreboard.edit")}
          onClick={() => setIsEditing(true)}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      )}
    </>
  );

  const finalizedBadge = game.gameStatus === GameStatus.FINALIZED && (
    <Badge variant="secondary">
      <Lock className="h-3 w-3" aria-hidden="true" />
      {t("game.scoreboard.resultsFinalized")}
    </Badge>
  );

  if (isLive) {
    return (
      <div aria-live="polite" aria-atomic={true}>
        {scoreArea}
        {finalizedBadge}
      </div>
    );
  }

  return (
    <>
      {scoreArea}
      {finalizedBadge}
    </>
  );
}
