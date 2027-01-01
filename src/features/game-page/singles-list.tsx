"use client";

import { distinctNames } from "@/features/game/distinct-names";
import { removeAthletes, removeSide } from "@/features/game-page/participant-actions";
import { useAddAthlete } from "@/features/game-page/use-add-athlete";
import { ownAthlete } from "@/features/game/own-athlete";
import { sideName } from "@/features/game/score/side-name";
import type { HasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { ChangeQuestion } from "@/components/playground/change-question";
import { Person } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import { ParticipationType } from "@/graphql/enums.generated";
import type { GameDetailFragment, GameSideFragment } from "@/features/game/game-detail.generated";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { UserPlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { AddSomebody } from "./add-somebody";
import { leaveQuestion } from "./leave-question";
import { participantsTitle } from "./participants-title";

const NOBODY = { name: null, user: null };

interface SinglesListProps {
  game: GameDetailFragment;
  sides: GameSideFragment[];
  currentUserId: string | null;
  isComing: boolean;
  canJoin: boolean;
  canLeave: boolean;
  canManageParticipants: boolean;
  isLogged: boolean;
  hasNumbers: HasNumbers;
}

export function SinglesList({
  game,
  sides,
  currentUserId,
  isComing,
  canJoin,
  canLeave,
  canManageParticipants,
  isLogged,
  hasNumbers,
}: SinglesListProps) {
  const { id: gameId, shareToken: token } = game;
  const t = useTranslations();
  const [isPending, send] = useChange();
  const addAthlete = useAddAthlete(send);

  const [isAskingToLeave, setIsAskingToLeave] = useState(false);
  const [idToRemove, setIdToRemove] = useState<string | null>(null);
  const leaveButtonRef = useRef<HTMLButtonElement>(null);

  const viewer = ownAthlete(sides, currentUserId);
  const viewerSide = sides.find(({ athletes }) => athletes.some(({ id }) => id === viewer?.id));
  const sideToRemove = sides.find(({ id }) => id === idToRemove);
  const showLeaveButton = viewer !== undefined && canLeave;
  const losesNumbers = viewer !== undefined && hasNumbers([viewer]);

  const names = distinctNames(
    sides.map((side) => sideName(side, ParticipationType.INDIVIDUAL, t)),
    t,
  );

  if (isAskingToLeave && !showLeaveButton) setIsAskingToLeave(false);
  if (idToRemove && !(sideToRemove && canRemove(sideToRemove))) setIdToRemove(null);

  const losesScoreOnLeaving = !isLogged && viewerSide?.score != null;

  function canRemove(side: GameSideFragment): boolean {
    if ((isComing || isLogged) && side === viewerSide) return false;
    return canManageParticipants || side.athletes.some(({ broughtByViewer }) => broughtByViewer);
  }

  function handleJoinGame(): void {
    if (currentUserId === null) return;
    addAthlete({ gameId, athlete: { userId: currentUserId }, token });
  }

  function handleLeaveGame(): void {
    if (!viewer) return;
    send((owner) => removeAthletes(owner, { gameId, athleteIds: [viewer.id] }), {
      worked: () => setIsAskingToLeave(false),
    });
  }

  function handleRemove({ id, athletes }: GameSideFragment): void {
    const worked = () => setIdToRemove(null);
    if (athletes.length > 0 && (isComing || !canManageParticipants)) {
      const athleteIds = athletes.map((athlete) => athlete.id);
      send((owner) => removeAthletes(owner, { gameId, athleteIds }), { worked });
    } else {
      send((owner) => removeSide(owner, { id }), { worked });
    }
  }

  function removeQuestion(side: GameSideFragment): string {
    const name = sideName(side, ParticipationType.INDIVIDUAL, t);
    if (isComing) return t("game.answers.takeOffQuestion", { name });
    return t(
      side.score
        ? "game.participants.removeScoredSideWarning"
        : "game.participants.removeStatsWarning",
      { name },
    );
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
              isLogged || losesNumbers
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

      {sides.length > 0 ? (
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
                  "flex flex-wrap content-start items-center gap-3",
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

                {canRemove(side) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      isComing || hasNumbers(side.athletes)
                        ? setIdToRemove(side.id)
                        : handleRemove(side)
                    }
                    disabled={isPending}
                    aria-label={t(
                      isComing
                        ? "game.answers.takeOffNamed"
                        : "game.participants.removeMemberNamed",
                      { name: names[index] },
                    )}
                    className="relative z-10 min-h-11 min-w-11 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}

                {currentUserId !== null ? (
                  <AddSomebody
                    game={game}
                    side={side}
                    viewerId={currentUserId}
                    className="basis-full justify-start"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {currentUserId !== null ? <AddSomebody game={game} viewerId={currentUserId} /> : null}

      <ChangeQuestion
        open={isAskingToLeave}
        onOpenChange={setIsAskingToLeave}
        title={t("game.participants.leaveGame")}
        description={leaveQuestion(
          {
            isLogged,
            canAddParticipants: canManageParticipants,
            losesNumbers,
            losses: t(
              losesScoreOnLeaving
                ? "game.participants.leaveScoredSideWarning"
                : "game.participants.leaveStatsWarning",
            ),
          },
          t,
        )}
        confirmLabel={t(isPending ? "common.pending.leaving" : "game.participants.leaveGame")}
        onConfirm={handleLeaveGame}
        isSending={isPending}
        finalFocus={() => leaveButtonRef.current ?? participantsTitle()}
      />
      <ChangeQuestion
        open={sideToRemove !== undefined}
        onOpenChange={() => setIdToRemove(null)}
        title={t(isComing ? "game.answers.takeOff" : "game.participants.removeMember")}
        description={sideToRemove ? removeQuestion(sideToRemove) : ""}
        confirmLabel={
          isPending
            ? t("common.pending.removing")
            : t(isComing ? "game.answers.takeOff" : "common.actions.remove")
        }
        confirmVariant="destructive"
        onConfirm={() => {
          if (sideToRemove) handleRemove(sideToRemove);
        }}
        isSending={isPending}
        finalFocus={() => participantsTitle()}
      />
    </div>
  );
}
