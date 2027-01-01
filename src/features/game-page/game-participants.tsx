"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { TypographyH4 } from "@/components/ui/typography";
import { ParticipationType } from "@/graphql/enums.generated";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { useHasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { AddSomebody } from "./add-somebody";
import { AnswerLists } from "./answer-lists";
import { AddTeamForm } from "./add-team-form";
import { PARTICIPANTS_TITLE_ID, participantsTitle } from "./participants-title";
import { SinglesList } from "./singles-list";
import { TeamCard } from "./team-card";

interface GameParticipantsProps {
  game: GameDetailFragment;
  currentUserId: string | null;
  isComing: boolean;
}

export function GameParticipants({
  game,
  currentUserId,
  isComing,
}: GameParticipantsProps) {
  const t = useTranslations();
  const addTeamChange = useChange();
  const [isAddingTeam] = addTeamChange;
  const [showAddTeamDialog, setShowAddTeamDialog] = useState(false);
  const addTeamButtonRef = useRef<HTMLButtonElement>(null);

  const hasNumbers = useHasNumbers(game.sportType);

  const { sides } = game;
  const isTeamBased = game.participationType === ParticipationType.TEAM;
  const hasNobody = !isComing && sides.length === 0 && game.answers.withoutSide.length === 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div id={PARTICIPANTS_TITLE_ID} tabIndex={-1}>
          <TypographyH4 as="h2">{t("game.participants.title")}</TypographyH4>
        </div>
        {game.canAddTeam && (
          <Button
            ref={addTeamButtonRef}
            variant="outline"
            size="sm"
            onClick={() => setShowAddTeamDialog(true)}
          >
            {t("game.participants.addTeam")}
          </Button>
        )}
      </div>

      {hasNobody && (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyDescription>
              {t("game.participants.noParticipants")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {isTeamBased && sides.length > 0 && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            sides.length >= 2 && "md:grid-cols-2",
          )}
        >
          {sides.map((side, index) => (
            <TeamCard
              key={side.id}
              team={side}
              otherTeams={sides.filter(({ id }) => id !== side.id)}
              game={game}
              isComing={isComing}
              currentUserId={currentUserId}
              hasNumbers={hasNumbers}
              sideIndex={index}
            />
          ))}
        </div>
      )}

      {!isTeamBased && (
        <SinglesList
          game={game}
          sides={sides}
          currentUserId={currentUserId}
          isComing={isComing}
          canJoin={game.canJoin}
          canLeave={game.canLeave}
          canManageParticipants={game.canAddParticipants}
          isLogged={game.recording !== null}
          hasNumbers={hasNumbers}
        />
      )}
      {!isTeamBased && currentUserId !== null ? (
        <AddSomebody game={game} viewerId={currentUserId} />
      ) : null}

      <AnswerLists
        game={game}
        isComing={isComing}
        currentUserId={currentUserId}
        hasNumbers={hasNumbers}
      />

      <Dialog
        open={showAddTeamDialog}
        onOpenChange={isAddingTeam ? undefined : setShowAddTeamDialog}
        disablePointerDismissal
      >
        <DialogContent
          finalFocus={() => addTeamButtonRef.current ?? participantsTitle()}
        >
          <DialogHeader>
            <DialogTitle>{t("game.participants.addTeam")}</DialogTitle>
          </DialogHeader>
          <AddTeamForm
            change={addTeamChange}
            gameId={game.id}
            onSuccess={() => setShowAddTeamDialog(false)}
            onCancel={() => setShowAddTeamDialog(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
