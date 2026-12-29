"use client";

import {
  joinTeam,
  leaveTeam,
  removeTeamParticipant,
} from "@/features/game-page/participant-actions";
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
import { Person } from "@/components/playground/person";
import type { PersonFragment } from "@/components/playground/person.generated";
import type { GameSideFragment } from "@/features/game/game-detail.generated";
import { sideName } from "@/features/game/score/side-name";
import { GameStatus, ParticipationType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import type { UserRef } from "@/lib/types/game";
import { cn } from "@/lib/utils";
import { ChevronRight, MoreHorizontal, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";

const BORDER_COLORS = [
  "border-l-primary",
  "border-l-accent",
  "border-l-[oklch(0.60_0.12_230)]",
  "border-l-[oklch(0.65_0.12_85)]",
] as const;

interface TeamCardProps {
  team: GameSideFragment;
  gameStatus: GameStatus;
  currentUserId: string;
  canLeave: boolean;
  canManageParticipants: boolean;
  sideIndex: number;
}

export function TeamCard({
  team,
  gameStatus,
  currentUserId,
  canLeave,
  canManageParticipants,
  sideIndex,
}: TeamCardProps) {
  const { athletes, canJoin } = team;
  const t = useTranslations();
  const router = useRouter();
  const [isPending, send] = useChange();
  const [showRemoveTeamDialog, setShowRemoveTeamDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const leaveButtonRef = useRef<HTMLButtonElement>(null);
  const optionsButtonRef = useRef<HTMLButtonElement>(null);
  const [userToRemove, setUserToRemove] = useState<UserRef | null>(null);

  const isOnTeam = (userId: string) => athletes.some(({ person }) => person.user?.id === userId);
  const gameHasStarted =
    gameStatus === GameStatus.IN_PROGRESS || gameStatus === GameStatus.COMPLETE;

  const showLeaveButton = isOnTeam(currentUserId) && canLeave;

  const borderColor = BORDER_COLORS[sideIndex % BORDER_COLORS.length];
  const teamName = sideName(team, ParticipationType.TEAM, t);

  if (showLeaveDialog && !showLeaveButton) setShowLeaveDialog(false);
  if (showRemoveTeamDialog && !canManageParticipants) setShowRemoveTeamDialog(false);
  if (userToRemove && !(canManageParticipants && isOnTeam(userToRemove.id))) setUserToRemove(null);

  function handleJoinTeam(): void {
    send((owner) => joinTeam(owner, { teamInstanceId: team.id, userId: currentUserId }), {
      input: () => {
        toast.add({ title: t("common.outcomes.refused"), type: "error" });
        router.refresh();
      },
    });
  }

  function handleLeaveTeam(): void {
    send((owner) => leaveTeam(owner, { teamInstanceId: team.id, userId: currentUserId }), {
      worked: () => setShowLeaveDialog(false),
    });
  }

  function handleRemoveUser(userId: string): void {
    send((owner) => leaveTeam(owner, { teamInstanceId: team.id, userId }), {
      worked: () => setUserToRemove(null),
    });
  }

  function handleRemoveTeam(): void {
    send((owner) => removeTeamParticipant(owner, { id: team.id }), {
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
                  gameHasStarted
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
              {athletes.map(({ id, person }) => (
                <AthleteRow
                  key={id}
                  person={person}
                  isCurrentUser={person.user?.id === currentUserId}
                  canRemove={canManageParticipants}
                  isPending={isPending}
                  onRemove={setUserToRemove}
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
              {t("game.participants.leaveTeamStatsWarning")}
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
              {t("game.participants.removeTeamConfirm", {
                teamName,
              })}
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
        open={userToRemove !== null}
        onOpenChange={isPending ? undefined : () => setUserToRemove(null)}
      >
        <AlertDialogContent finalFocus={() => document.getElementById("participants-title")}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("game.participants.removeMember")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {userToRemove
                ? t("game.participants.removeMemberConfirm", {
                    userName: userToRemove.displayName,
                  })
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (userToRemove) handleRemoveUser(userToRemove.id);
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
  canRemove: boolean;
  isPending: boolean;
  onRemove: (user: UserRef) => void;
}

function AthleteRow({
  person,
  isCurrentUser,
  canRemove,
  isPending,
  onRemove,
}: AthleteRowProps) {
  const t = useTranslations();
  const { user } = person;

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

      {user && (
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <ChevronRight
            className="size-3.5 text-muted-foreground [@media(hover:hover)]:hidden"
            aria-hidden="true"
          />

          {canRemove && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onRemove(user)}
              disabled={isPending}
              aria-label={t("game.participants.removeMember")}
              className={cn(
                "min-h-11 min-w-11",
                "[@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover/roster-row:flex [@media(hover:hover)]:group-focus-within/roster-row:flex",
              )}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
