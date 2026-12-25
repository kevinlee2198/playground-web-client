"use client";

import { CircleCheck, Pencil } from "lucide-react";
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
import { TypographyLarge, TypographyMuted } from "@/components/ui/typography";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { isKnownSport } from "@/lib/constants";
import type { ParticipantMetadataFragment } from "@/graphql/game.generated";
import type { GameDetailFragment } from "./live/game-detail-client.generated";

function editableBestOf(bestOf: number | null, fallback: number, savedSets: number): number {
  return Math.max(bestOf != null && bestOf >= 1 ? bestOf : fallback, savedSets);
}

function savedSetCount(metadata: ParticipantMetadataFragment | null): number {
  switch (metadata?.__typename) {
    case "TennisParticipantMetadata":
    case "VolleyballParticipantMetadata":
      return metadata.sets.length;
    case "PickleballParticipantMetadata":
      return metadata.games.length;
    default:
      return 0;
  }
}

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
    game.viewerCan.update &&
    isKnownSport(game.sportType) &&
    (game.gameStatus === GameStatus.IN_PROGRESS ||
      game.gameStatus === GameStatus.COMPLETE);

  const wasEditingRef = useRef(false);
  useEffect(() => {
    if (isEditing) {
      requestAnimationFrame(() => {
        const form = formContainerRef.current;
        (form?.querySelector("input") ?? form?.querySelector("button"))?.focus();
      });
    } else if (wasEditingRef.current) {
      editButtonRef.current?.focus();
    }
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  const isFinalized = game.gameStatus === GameStatus.FINALIZED;
  useEffect(() => {
    if (!isFinalized || !isEditing || isSaving) return;
    const frame = requestAnimationFrame(() => {
      setIsEditing(false);
      toast.add({ title: t("game.live.resultsFinalizedWhileEditing"), type: "error" });
    });
    return () => cancelAnimationFrame(frame);
  }, [isFinalized, isEditing, isSaving, t]);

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
  const nameA = getParticipantName(participantA, t);
  const nameB = getParticipantName(participantB, t);
  const savedSets = Math.max(
    savedSetCount(participantA.metadata),
    savedSetCount(participantB.metadata),
  );

  function renderScoreForm(): ReactNode {
    switch (game.sportType) {
      case SportType.BASEBALL:
        return (
          <BaseballScoreForm
            change={scoreChange}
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
            change={scoreChange}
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
            change={scoreChange}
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
            change={scoreChange}
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            bestOf={editableBestOf(
              game.metadata.__typename === "TennisGameMetadata"
                ? game.metadata.tennisBestOf
                : null,
              3,
              savedSets,
            )}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.PICKLEBALL:
        return (
          <PickleballScoreForm
            change={scoreChange}
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            bestOf={editableBestOf(
              game.metadata.__typename === "PickleballGameMetadata"
                ? game.metadata.pickleballBestOf
                : null,
              3,
              savedSets,
            )}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      case SportType.VOLLEYBALL:
        return (
          <VolleyballScoreForm
            change={scoreChange}
            participantA={participantA}
            participantB={participantB}
            nameA={nameA}
            nameB={nameB}
            bestOf={editableBestOf(
              game.metadata.__typename === "VolleyballGameMetadata"
                ? game.metadata.volleyballBestOf
                : null,
              5,
              savedSets,
            )}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
        );
      default:
        game.sportType satisfies never;
        return null;
    }
  }

  const editButton = canEdit ? (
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
  ) : null;

  function renderScoreArea(): ReactNode {
    if (isEditing) {
      return <div ref={formContainerRef}>{renderScoreForm()}</div>;
    }
    if (!game.scoreRecorded || !isKnownSport(game.sportType)) {
      return (
        <div className="flex flex-col items-center gap-2 text-center">
          {statusPill}
          <TypographyLarge className="max-w-full text-2xl font-bold font-heading text-pretty wrap-anywhere">
            {`${nameA} ${t("profile.games.vs")} ${nameB}`}
          </TypographyLarge>
          {game.scoreRecorded ? null : (
            <TypographyMuted>{t("game.scoreboard.noScoreRecorded")}</TypographyMuted>
          )}
          {editButton}
        </div>
      );
    }
    return (
      <>
        <GameScore
          sportType={game.sportType}
          participants={participants}
          statusPill={statusPill}
          size="lg"
          showWinner={!isLive}
        />
        {editButton}
      </>
    );
  }

  const confirmedBadge = game.gameStatus === GameStatus.FINALIZED && (
    <Badge variant="secondary">
      <CircleCheck className="h-3 w-3" aria-hidden="true" />
      {t("game.scoreboard.confirmed")}
    </Badge>
  );

  if (isLive) {
    return (
      <div aria-live="polite" aria-atomic={true}>
        {renderScoreArea()}
      </div>
    );
  }

  return (
    <>
      {renderScoreArea()}
      {confirmedBadge}
    </>
  );
}
