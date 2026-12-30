"use client";

import { distinctNames } from "@/features/game/distinct-names";
import {
  moveAthlete,
  removeAthletes,
  removeSide,
} from "@/features/game-page/participant-actions";
import { useJoin } from "@/features/game-page/use-join";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { Person, personName } from "@/components/playground/person";
import type { PersonFragment } from "@/components/playground/person.generated";
import type { GameSideFragment } from "@/features/game/game-detail.generated";
import { ownAthleteId } from "@/features/game/own-athlete";
import { sideName } from "@/features/game/score/side-name";
import type { HasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { ParticipationType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { cn } from "@/lib/utils";
import { ArrowRightLeft, ChevronRight, MoreHorizontal, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

const BORDER_COLORS = [
  "border-l-primary",
  "border-l-accent",
  "border-l-[oklch(0.60_0.12_230)]",
  "border-l-[oklch(0.65_0.12_85)]",
] as const;

interface TeamCardProps {
  team: GameSideFragment;
  otherTeams: GameSideFragment[];
  gameId: string;
  currentUserId: string;
  canLeave: boolean;
  canManageParticipants: boolean;
  hasNumbers: HasNumbers;
  sideIndex: number;
}

export function TeamCard({
  team,
  otherTeams,
  gameId,
  currentUserId,
  canLeave,
  canManageParticipants,
  hasNumbers,
  sideIndex,
}: TeamCardProps) {
  const { athletes, canJoin } = team;
  const t = useTranslations();
  const [isPending, send] = useChange();
  const join = useJoin(send, {
    gameId,
    sideId: team.id,
    athlete: { userId: currentUserId },
  });
  const [showRemoveTeamDialog, setShowRemoveTeamDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const leaveButtonRef = useRef<HTMLButtonElement>(null);
  const optionsButtonRef = useRef<HTMLButtonElement>(null);
  const [idToRemove, setIdToRemove] = useState<string | null>(null);

  const viewerId = ownAthleteId([team], currentUserId);
  const viewerIdOnOtherTeam = ownAthleteId(otherTeams, currentUserId);
  const athleteToRemove = athletes.find(({ id }) => id === idToRemove);

  const showLeaveButton = viewerId !== null && canLeave;

  const borderColor = BORDER_COLORS[sideIndex % BORDER_COLORS.length];
  const teamName = sideName(team, ParticipationType.TEAM, t);
  const names = distinctNames(
    athletes.map(({ person }) => personName(person, t)),
    t,
  );

  if (showLeaveDialog && !showLeaveButton) setShowLeaveDialog(false);
  if (showRemoveTeamDialog && !canManageParticipants) setShowRemoveTeamDialog(false);
  if (idToRemove && !(canManageParticipants && athleteToRemove)) setIdToRemove(null);

  function handleMoveAthlete(athleteId: string, sideId: string): void {
    send((owner) => moveAthlete(owner, { athleteId, sideId }), {
      worked: () =>
        document.getElementById("participants-title")?.focus({ preventScroll: true }),
    });
  }

  function handleJoinTeam(): void {
    if (viewerIdOnOtherTeam) handleMoveAthlete(viewerIdOnOtherTeam, team.id);
    else join();
  }

  function handleRemoveAthlete(id: string): void {
    send((owner) => removeAthletes(owner, { gameId, athleteIds: [id] }), {
      worked: () => {
        setShowLeaveDialog(false);
        setIdToRemove(null);
      },
    });
  }

  function handleLeaveTeam(): void {
    if (viewerId) handleRemoveAthlete(viewerId);
  }

  function handleRemoveTeam(): void {
    send((owner) => removeSide(owner, { id: team.id }), {
      worked: () => setShowRemoveTeamDialog(false),
    });
  }

  return (
    <>
      <div
        className={cn(
          "bg-card rounded-2xl shadow-card border-l-[3px]",
          "motion-safe:hover:shadow-card-hover motion-safe:hover:-translate-y-0.5 transition-[transform,box-shadow]",
          borderColor,
        )}
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <TypographySmall className="font-bold truncate">{teamName}</TypographySmall>
            <Badge variant="secondary" className="shrink-0">
              {t("game.participants.memberCount", {
                count: athletes.length,
              })}
            </Badge>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {showLeaveButton && (
              <Button
                ref={leaveButtonRef}
                variant="outline"
                size="sm"
                onClick={
                  viewerId && hasNumbers([{ id: viewerId }])
                    ? () => setShowLeaveDialog(true)
                    : handleLeaveTeam
                }
                disabled={isPending}
              >
                {t("game.participants.leaveTeam")}
              </Button>
            )}
            {canJoin && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleJoinTeam}
                disabled={isPending}
              >
                {t("game.participants.joinTeam")}
              </Button>
            )}
            {canManageParticipants && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  ref={optionsButtonRef}
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={t("game.participants.teamOptions")}
                      className="min-h-11 min-w-11"
                    />
                  }
                >
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setShowRemoveTeamDialog(true)}
                  >
                    <Trash2 className="h-4 w-4" />
                    {t("game.participants.removeTeam")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        <div className="px-4 pb-4">
          {athletes.length > 0 ? (
            <div className="divide-y divide-border">
              {athletes.map(({ id, person }, index) => (
                <AthleteRow
                  key={id}
                  person={person}
                  isCurrentUser={id === viewerId}
                  canManage={canManageParticipants}
                  distinctName={names[index]}
                  otherTeams={otherTeams}
                  isPending={isPending}
                  onMove={(sideId) => handleMoveAthlete(id, sideId)}
                  onRemove={() => setIdToRemove(id)}
                />
              ))}
            </div>
          ) : (
            <div className="py-8 flex flex-col items-center gap-3">
              <TypographyMuted className="text-center">
                {t("game.participants.noMembersYet")}
              </TypographyMuted>
              {canJoin && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleJoinTeam}
                  disabled={isPending}
                >
                  {t("game.participants.joinTeam")}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={showLeaveDialog} onOpenChange={isPending ? undefined : setShowLeaveDialog}>
        <AlertDialogContent
          finalFocus={() => leaveButtonRef.current ?? document.getElementById("participants-title")}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("game.participants.leaveTeam")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("game.participants.leaveStatsWarning")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLeaveTeam}
              disabled={isPending}
              focusableWhenDisabled
            >
              {isPending
                ? t("common.pending.leaving")
                : t("game.participants.leaveTeam")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={showRemoveTeamDialog}
        onOpenChange={isPending ? undefined : setShowRemoveTeamDialog}
      >
        <AlertDialogContent
          finalFocus={() => optionsButtonRef.current ?? document.getElementById("participants-title")}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("game.participants.removeTeam")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("game.participants.removeTeamConfirm", { teamName })}
              {hasNumbers(athletes) ? ` ${t("game.participants.removeTeamStatsWarning")}` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveTeam}
              disabled={isPending}
              focusableWhenDisabled
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isPending
                ? t("common.pending.removing")
                : t("game.participants.removeTeam")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={athleteToRemove !== undefined}
        onOpenChange={isPending ? undefined : () => setIdToRemove(null)}
      >
        <AlertDialogContent finalFocus={() => document.getElementById("participants-title")}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("game.participants.removeMember")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {athleteToRemove
                ? t("game.participants.removeMemberConfirm", {
                    userName: personName(athleteToRemove.person, t),
                  })
                : ""}
              {athleteToRemove && hasNumbers([athleteToRemove])
                ? ` ${t("game.participants.removeStatsWarning", {
                    name: personName(athleteToRemove.person, t),
                  })}`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (athleteToRemove) handleRemoveAthlete(athleteToRemove.id);
              }}
              disabled={isPending}
              focusableWhenDisabled
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isPending
                ? t("common.pending.removing")
                : t("common.actions.remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface AthleteRowProps {
  person: PersonFragment;
  isCurrentUser: boolean;
  canManage: boolean;
  distinctName: string;
  otherTeams: GameSideFragment[];
  isPending: boolean;
  onMove: (sideId: string) => void;
  onRemove: () => void;
}

function AthleteRow({
  person,
  isCurrentUser,
  canManage,
  distinctName,
  otherTeams,
  isPending,
  onMove,
  onRemove,
}: AthleteRowProps) {
  const t = useTranslations();

  return (
    <div
      className={cn(
        "group/roster-row flex items-center gap-3 py-2.5 px-1",
        isCurrentUser && "bg-secondary rounded-md",
      )}
    >
      <Person person={person} />

      {isCurrentUser && (
        <Badge
          variant="secondary"
          aria-label={t("common.labels.you")}
          className="shrink-0"
        >
          {t("common.labels.you")}
        </Badge>
      )}

      <div className="ml-auto flex items-center gap-1 shrink-0">
        {person.user && (
          <ChevronRight
            className="size-3.5 text-muted-foreground [@media(hover:hover)]:hidden"
            aria-hidden="true"
          />
        )}

        {canManage && (
          <div className="opacity-0 transition-opacity group-hover/roster-row:opacity-100 group-focus-within/roster-row:opacity-100 has-data-popup-open:opacity-100 [@media(hover:hover)]:-my-1.5 [@media(hover:none)]:opacity-100">
            {otherTeams.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={isPending}
                      aria-label={t("game.participants.memberOptions", { name: distinctName })}
                      className="min-h-11 min-w-11"
                    />
                  }
                >
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto max-w-72 wrap-anywhere">
                  {otherTeams.map((team) => (
                    <DropdownMenuItem key={team.id} onClick={() => onMove(team.id)}>
                      <ArrowRightLeft className="h-4 w-4" />
                      {otherTeams.length === 1
                        ? t("game.participants.moveToOtherTeam")
                        : t("game.participants.moveToTeam", {
                            teamName: sideName(team, ParticipationType.TEAM, t),
                          })}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuItem variant="destructive" onClick={onRemove}>
                    <X className="h-4 w-4" />
                    {t("common.actions.remove")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                onClick={onRemove}
                disabled={isPending}
                aria-label={t("game.participants.removeMemberNamed", { name: distinctName })}
                className="min-h-11 min-w-11"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
