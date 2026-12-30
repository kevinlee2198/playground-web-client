"use client";

import { personName } from "@/components/playground/person";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { distinctNames } from "@/features/game/distinct-names";
import type { GameAthleteFragment, GameSideFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import {
  addAthlete,
  moveAthlete,
  removeAthletes,
} from "@/features/game-page/participant-actions";
import type { HasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { ParticipationType } from "@/graphql/enums.generated";
import type { useChange } from "@/hooks/use-change";
import { ArrowRightLeft, MoreHorizontal, UserCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AthleteRow } from "./athlete-row";
import { useInputRefusal } from "./use-input-refusal";
import { useRequestIds } from "./use-request-ids";

export interface AthleteOptions {
  teamsToMoveTo?: GameSideFragment[];
  canPutIn?: boolean;
  canTakeOff: boolean;
}

type RowAthlete = Pick<GameAthleteFragment, "id" | "person">;

interface AthleteRowsProps<TAthlete extends RowAthlete> {
  athletes: TAthlete[];
  optionsOf: (athlete: TAthlete) => AthleteOptions;
  isSilent?: (athlete: TAthlete) => boolean;
  isOrdered?: boolean;
  gameId: string;
  sideId?: string;
  isComing: boolean;
  currentUserId: string;
  hasNumbers: HasNumbers;
  change: ReturnType<typeof useChange>;
}

function focusParticipants() {
  document.getElementById("participants-title")?.focus({ preventScroll: true });
}

export function AthleteRows<TAthlete extends RowAthlete>({
  athletes,
  optionsOf,
  isSilent,
  isOrdered = false,
  gameId,
  sideId,
  isComing,
  currentUserId,
  hasNumbers,
  change: [isPending, send],
}: AthleteRowsProps<TAthlete>) {
  const t = useTranslations();
  const showInputRefusal = useInputRefusal();
  const { requestIdFor, forget } = useRequestIds();
  const [idToTakeOff, setIdToTakeOff] = useState<string | null>(null);

  const List = isOrdered ? "ol" : "ul";
  const names = distinctNames(
    athletes.map(({ person }) => personName(person, t)),
    t,
  );
  function rowOptions(athlete: TAthlete): AthleteOptions {
    const options = optionsOf(athlete);
    const answersForThemselves = isComing && athlete.person.user?.id === currentUserId;
    return answersForThemselves ? { ...options, canPutIn: false, canTakeOff: false } : options;
  }

  const athleteToTakeOff = athletes.find(({ id }) => id === idToTakeOff);
  const nameToTakeOff = athleteToTakeOff ? personName(athleteToTakeOff.person, t) : "";

  if (idToTakeOff && !(athleteToTakeOff && rowOptions(athleteToTakeOff).canTakeOff)) {
    setIdToTakeOff(null);
  }

  function handleMove(athleteId: string, newSideId: string): void {
    send((owner) => moveAthlete(owner, { athleteId, sideId: newSideId }), {
      worked: focusParticipants,
    });
  }

  function handlePutIn(userId: string): void {
    const athlete = { userId };
    const requestId = requestIdFor(athlete);
    send((owner) => addAthlete(owner, { requestId, gameId, sideId, athlete }), {
      worked: () => {
        forget(athlete);
        focusParticipants();
      },
      input: showInputRefusal,
    });
  }

  function handleTakeOff(athleteId: string): void {
    send((owner) => removeAthletes(owner, { gameId, athleteIds: [athleteId] }), {
      worked: () => setIdToTakeOff(null),
    });
  }

  function takeOffQuestion(athlete: TAthlete): string {
    const question = isComing
      ? t("game.answers.takeOffQuestion", { name: nameToTakeOff })
      : t("game.participants.removeMemberConfirm", { userName: nameToTakeOff });
    return hasNumbers([athlete])
      ? `${question} ${t("game.participants.removeStatsWarning", { name: nameToTakeOff })}`
      : question;
  }

  return (
    <>
      <List className="divide-y divide-border">
        {athletes.map((athlete, index) => {
          const { id, person } = athlete;
          const userId = person.user?.id;
          return (
            <li key={id}>
              <AthleteRow
                person={person}
                isCurrentUser={userId === currentUserId}
                isSilent={isSilent?.(athlete)}
              >
                <AthleteMenu
                  name={names[index]}
                  options={rowOptions(athlete)}
                  isOnATeam={sideId !== undefined}
                  isComing={isComing}
                  isPending={isPending}
                  onMove={(newSideId) => handleMove(id, newSideId)}
                  onPutIn={userId ? () => handlePutIn(userId) : undefined}
                  onTakeOff={() => setIdToTakeOff(id)}
                />
              </AthleteRow>
            </li>
          );
        })}
      </List>

      <AlertDialog
        open={athleteToTakeOff !== undefined}
        onOpenChange={isPending ? undefined : () => setIdToTakeOff(null)}
      >
        <AlertDialogContent finalFocus={() => document.getElementById("participants-title")}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(isComing ? "game.answers.takeOff" : "game.participants.removeMember")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {athleteToTakeOff ? takeOffQuestion(athleteToTakeOff) : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (athleteToTakeOff) handleTakeOff(athleteToTakeOff.id);
              }}
              disabled={isPending}
              focusableWhenDisabled
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isPending
                ? t("common.pending.removing")
                : t(isComing ? "game.answers.takeOff" : "common.actions.remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface AthleteMenuProps {
  name: string;
  options: AthleteOptions;
  isOnATeam: boolean;
  isComing: boolean;
  isPending: boolean;
  onMove: (sideId: string) => void;
  onPutIn?: () => void;
  onTakeOff: () => void;
}

function AthleteMenu({
  name,
  options: { teamsToMoveTo = [], canPutIn = false, canTakeOff },
  isOnATeam,
  isComing,
  isPending,
  onMove,
  onPutIn,
  onTakeOff,
}: AthleteMenuProps) {
  const t = useTranslations();
  const isPutInOffered = canPutIn && onPutIn !== undefined;
  const hasMenu = teamsToMoveTo.length > 0 || (isPutInOffered && canTakeOff);

  if (isPutInOffered && !hasMenu) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={onPutIn}
        disabled={isPending}
        aria-label={t("game.answers.putInNamed", { name })}
        className="min-h-11"
      >
        {t("game.answers.putIn")}
      </Button>
    );
  }
  if (!hasMenu && !canTakeOff) return null;

  return (
    <div className="opacity-0 transition-opacity group-hover/roster-row:opacity-100 group-focus-within/roster-row:opacity-100 has-data-popup-open:opacity-100 [@media(hover:hover)]:-my-1.5 [@media(hover:none)]:opacity-100">
      {hasMenu ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                disabled={isPending}
                aria-label={t("game.participants.memberOptions", { name })}
                className="min-h-11 min-w-11"
              />
            }
          >
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto max-w-72 wrap-anywhere">
            {isPutInOffered ? (
              <DropdownMenuItem onClick={onPutIn}>
                <UserCheck className="h-4 w-4" />
                {t("game.answers.putIn")}
              </DropdownMenuItem>
            ) : null}
            {teamsToMoveTo.map((team) => (
              <DropdownMenuItem key={team.id} onClick={() => onMove(team.id)}>
                <ArrowRightLeft className="h-4 w-4" />
                {isOnATeam && teamsToMoveTo.length === 1
                  ? t("game.participants.moveToOtherTeam")
                  : t("game.participants.moveToTeam", {
                      teamName: sideName(team, ParticipationType.TEAM, t),
                    })}
              </DropdownMenuItem>
            ))}
            {canTakeOff ? (
              <DropdownMenuItem variant="destructive" onClick={onTakeOff}>
                <X className="h-4 w-4" />
                {t(isComing ? "game.answers.takeOff" : "common.actions.remove")}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          onClick={onTakeOff}
          disabled={isPending}
          aria-label={t(
            isComing ? "game.answers.takeOffNamed" : "game.participants.removeMemberNamed",
            { name },
          )}
          className="min-h-11 min-w-11"
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
