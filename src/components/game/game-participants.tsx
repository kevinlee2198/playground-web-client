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
import {
  getSportMaxParticipants,
  getSportParticipationType,
  getFormatFromMetadata,
  isKnownSport,
  ParticipationType,
} from "@/lib/constants";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { useChange } from "@/hooks/use-change";
import { isUserRef } from "@/lib/types/game";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { AddTeamForm } from "./add-team-form";
import { IndividualParticipantList } from "./individual-participant-list";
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

  const sportFormat = getFormatFromMetadata(game.metadata);
  const knownSport = isKnownSport(game.sportType);
  const isTeamBased = knownSport
    ? getSportParticipationType(game.sportType, sportFormat) === ParticipationType.TEAM
    : game.participants.edges.every((edge) => edge.node.__typename === "TeamInstance");
  const canJoin = knownSport && game.viewerCan.join;
  const hasParticipants = game.participants.edges.length > 0;
  const maxParticipants = getSportMaxParticipants(game.sportType, sportFormat);
  const atParticipantLimit = game.participants.edges.length >= maxParticipants;

  const isUserOnAnyTeam =
    isTeamBased &&
    game.participants.edges.some(
      (edge) =>
        edge.node.__typename === "TeamInstance" &&
        edge.node.roster.some((u) => isUserRef(u) && u.id === currentUserId),
    );

  const teamCount = isTeamBased ? game.participants.edges.length : 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div id="participants-title" tabIndex={-1}>
          <TypographyH4 as="h2">{t("game.participants.title")}</TypographyH4>
        </div>
        {knownSport &&
          isTeamBased &&
          !atParticipantLimit &&
          game.viewerCan.addParticipants && (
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

      {!hasParticipants && (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyDescription>
              {t("game.participants.noParticipants")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {isTeamBased && hasParticipants && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            teamCount >= 2 && "md:grid-cols-2",
          )}
        >
          {game.participants.edges.map((edge, index) => {
            const participant = edge.node;
            if (participant.__typename === "TeamInstance") {
              return (
                <TeamCard
                  key={participant.id}
                  team={participant}
                  gameStatus={game.gameStatus}
                  currentUserId={currentUserId}
                  isUserOnAnyTeam={isUserOnAnyTeam}
                  canJoin={canJoin}
                  canLeave={game.viewerCan.leave}
                  canManageParticipants={game.viewerCan.addParticipants}
                  participantIndex={index}
                />
              );
            }
            return null;
          })}
        </div>
      )}

      {!isTeamBased && (
        <IndividualParticipantList
          participants={game.participants.edges.map((edge) => edge.node)}
          gameId={game.id}
          currentUserId={currentUserId}
          atParticipantLimit={atParticipantLimit}
          canJoin={canJoin}
          canLeave={game.viewerCan.leave}
          canManageParticipants={game.viewerCan.addParticipants}
        />
      )}

      <Dialog
        open={showAddTeamDialog}
        onOpenChange={isAddingTeam ? undefined : setShowAddTeamDialog}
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
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
