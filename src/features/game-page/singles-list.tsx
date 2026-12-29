"use client";

import { removeAthletes, removeSide } from "@/features/game-page/participant-actions";
import { removeMemberLabels } from "@/features/game-page/remove-member-labels";
import { useJoin } from "@/features/game-page/use-join";
import { sideName } from "@/features/game/score/side-name";
import { Person } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { ParticipationType } from "@/graphql/enums.generated";
import type { GameSideFragment } from "@/features/game/game-detail.generated";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";

const NOBODY = { name: null, user: null };

interface SinglesListProps {
  sides: GameSideFragment[];
  gameId: string;
  currentUserId: string;
  canJoin: boolean;
  canLeave: boolean;
  canManageParticipants: boolean;
}

export function SinglesList({
  sides,
  gameId,
  currentUserId,
  canJoin,
  canLeave,
  canManageParticipants,
}: SinglesListProps) {
  const t = useTranslations();
  const change = useChange();
  const [isPending, send] = change;
  const handleJoinGame = useJoin(change, { gameId, athlete: { userId: currentUserId } });

  const viewer = sides
    .flatMap(({ athletes }) => athletes)
    .find(({ person }) => person.user?.id === currentUserId);

  const removeLabels = removeMemberLabels(
    sides.map((side) => sideName(side, ParticipationType.INDIVIDUAL, t)),
    t,
  );

  function handleLeaveGame(athleteId: string): void {
    send((owner) => removeAthletes(owner, { gameId, athleteIds: [athleteId] }));
  }

  function handleRemoveSide(id: string): void {
    send((owner) => removeSide(owner, { id }));
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {viewer && canLeave && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleLeaveGame(viewer.id)}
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
                    onClick={() => handleRemoveSide(side.id)}
                    disabled={isPending}
                    aria-label={removeLabels[index]}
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
    </div>
  );
}
