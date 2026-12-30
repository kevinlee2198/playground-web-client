"use client";

import { distinctNames } from "@/features/game/distinct-names";
import { removeAthletes, removeSide } from "@/features/game-page/participant-actions";
import { useJoin } from "@/features/game-page/use-join";
import { ownAthleteId } from "@/features/game/own-athlete";
import { sideName } from "@/features/game/score/side-name";
import type { HasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { ChangeQuestion } from "@/components/playground/change-question";
import { Person } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { ParticipationType } from "@/graphql/enums.generated";
import type { GameSideFragment } from "@/features/game/game-detail.generated";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

const NOBODY = { name: null, user: null };

interface SinglesListProps {
  sides: GameSideFragment[];
  gameId: string;
  currentUserId: string;
  canJoin: boolean;
  canLeave: boolean;
  canManageParticipants: boolean;
  isLogged: boolean;
  hasNumbers: HasNumbers;
}

export function SinglesList({
  sides,
  gameId,
  currentUserId,
  canJoin,
  canLeave,
  canManageParticipants,
  isLogged,
  hasNumbers,
}: SinglesListProps) {
  const t = useTranslations();
  const [isPending, send] = useChange();
  const handleJoinGame = useJoin(send, { gameId, athlete: { userId: currentUserId } });

  const [isAskingToLeave, setIsAskingToLeave] = useState(false);
  const [idToRemove, setIdToRemove] = useState<string | null>(null);
  const leaveButtonRef = useRef<HTMLButtonElement>(null);

  const viewerSide = sides.find((side) => ownAthleteId([side], currentUserId) !== null);
  const viewerId = ownAthleteId(sides, currentUserId);
  const sideToRemove = sides.find(({ id }) => id === idToRemove);
  const showLeaveButton = viewerId !== null && canLeave;

  const names = distinctNames(
    sides.map((side) => sideName(side, ParticipationType.INDIVIDUAL, t)),
    t,
  );

  if (isAskingToLeave && !showLeaveButton) setIsAskingToLeave(false);
  if (idToRemove && !(canManageParticipants && sideToRemove)) setIdToRemove(null);

  const losesScoreOnLeaving = !isLogged && viewerSide?.score != null;

  function handleLeaveGame(): void {
    if (!viewerId) return;
    send((owner) => removeAthletes(owner, { gameId, athleteIds: [viewerId] }), {
      worked: () => setIsAskingToLeave(false),
    });
  }

  function handleRemoveSide(id: string): void {
    send((owner) => removeSide(owner, { id }), { worked: () => setIdToRemove(null) });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {showLeaveButton && (
          <Button
            ref={leaveButtonRef}
            variant="outline"
            size="sm"
            onClick={
              viewerId && hasNumbers([{ id: viewerId }])
                ? () => setIsAskingToLeave(true)
                : handleLeaveGame
            }
            disabled={isPending}
          >
            {t("game.participants.leaveGame")}
          </Button>
        )}
        {canJoin && (
          <Button
            variant="default"
            size="sm"
            onClick={handleJoinGame}
            disabled={isPending}
          >
            <UserPlus className="mr-2 h-4 w-4" />
            {t("game.participants.joinGame")}
          </Button>
        )}
      </div>

      {sides.length === 0 ? (
        <Empty className="border-none">
          <EmptyHeader>
            <EmptyDescription>
              {t("game.participants.noParticipants")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div
          className={cn(
            sides.length === 2
              ? "grid grid-cols-1 md:grid-cols-2 gap-4"
              : "flex flex-col gap-4",
          )}
        >
          {sides.map((side, index) => {
            const person = side.athletes[0]?.person ?? NOBODY;

            return (
              <div
                key={side.id}
                className={cn(
                  "relative bg-card rounded-xl shadow-card p-4",
                  "flex items-center gap-3",
                  "focus-within:ring-2 focus-within:ring-ring",
                  person.user &&
                    "motion-safe:hover:shadow-card-hover motion-safe:hover:-translate-y-0.5 transition-[transform,box-shadow]",
                )}
              >
                <Person
                  person={person}
                  size="lg"
                  className={cn(
                    "flex-1 font-semibold",
                    person.user &&
                      "after:absolute after:inset-0 after:z-[1] focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline-none",
                  )}
                />

                {canManageParticipants && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      hasNumbers(side.athletes)
                        ? setIdToRemove(side.id)
                        : handleRemoveSide(side.id)
                    }
                    disabled={isPending}
                    aria-label={t("game.participants.removeMemberNamed", { name: names[index] })}
                    className="relative z-10 min-h-11 min-w-11 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ChangeQuestion
        open={isAskingToLeave}
        onOpenChange={setIsAskingToLeave}
        title={t("game.participants.leaveGame")}
        description={t(
          losesScoreOnLeaving
            ? "game.participants.leaveScoredSideWarning"
            : "game.participants.leaveStatsWarning",
        )}
        confirmLabel={t(isPending ? "common.pending.leaving" : "game.participants.leaveGame")}
        onConfirm={handleLeaveGame}
        isSending={isPending}
        finalFocus={() => leaveButtonRef.current ?? document.getElementById("participants-title")}
      />
      <ChangeQuestion
        open={sideToRemove !== undefined}
        onOpenChange={() => setIdToRemove(null)}
        title={t("game.participants.removeMember")}
        description={
          sideToRemove
            ? t(
                sideToRemove.score
                  ? "game.participants.removeScoredSideWarning"
                  : "game.participants.removeStatsWarning",
                { name: sideName(sideToRemove, ParticipationType.INDIVIDUAL, t) },
              )
            : ""
        }
        confirmLabel={t(isPending ? "common.pending.removing" : "common.actions.remove")}
        confirmVariant="destructive"
        onConfirm={() => {
          if (sideToRemove) handleRemoveSide(sideToRemove.id);
        }}
        isSending={isPending}
        finalFocus={() => document.getElementById("participants-title")}
      />
    </div>
  );
}
