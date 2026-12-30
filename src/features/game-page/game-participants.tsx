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
import { AddTeamForm } from "./add-team-form";
import { SinglesList } from "./singles-list";
import { TeamCard } from "./team-card";

interface GameParticipantsProps {
  game: GameDetailFragment;
  currentUserId: string;
}

export function GameParticipants({
  game,
  currentUserId,
}: GameParticipantsProps) {
  const t = useTranslations();
  const addTeamChange = useChange();
  const [isAddingTeam] = addTeamChange;
  const [showAddTeamDialog, setShowAddTeamDialog] = useState(false);
  const addTeamButtonRef = useRef<HTMLButtonElement>(null);

  const hasNumbers = useHasNumbers(game.sportType);

  const { sides } = game;
  const isTeamBased = game.participationType === ParticipationType.TEAM;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div id="participants-title" tabIndex={-1}>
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

      {isTeamBased && sides.length === 0 && (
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
              gameId={game.id}
              currentUserId={currentUserId}
              canLeave={game.canLeave}
              canManageParticipants={game.canAddParticipants}
              hasNumbers={hasNumbers}
              sideIndex={index}
            />
          ))}
        </div>
      )}

      {!isTeamBased && (
        <SinglesList
          sides={sides}
          gameId={game.id}
          currentUserId={currentUserId}
          canJoin={game.canJoin}
          canLeave={game.canLeave}
          canManageParticipants={game.canAddParticipants}
          isLogged={game.recording !== null}
          hasNumbers={hasNumbers}
        />
      )}

      <Dialog
        open={showAddTeamDialog}
        onOpenChange={isAddingTeam ? undefined : setShowAddTeamDialog}
        disablePointerDismissal
      >
        <DialogContent
          finalFocus={() =>
            addTeamButtonRef.current ?? document.getElementById("participants-title")
          }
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
