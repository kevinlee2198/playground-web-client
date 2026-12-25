"use client";

import {
  joinTeam,
  leaveTeam,
  removeTeamParticipant,
} from "@/app/[locale]/game/participant-actions";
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
import { deriveTeamName } from "@/components/game/score/participant-utils";
import { GameStatus } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { Link, useRouter } from "@/i18n/navigation";
import type { GameLiveFragment } from "@/graphql/game.generated";
import { isUserRef, type UserRef } from "@/lib/types/game";
import { cn } from "@/lib/utils";
import { ChevronRight, MoreHorizontal, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { HiddenUserAvatar, UserAvatar } from "@/components/ui/user-avatar";

const BORDER_COLORS = [
  "border-l-primary",
  "border-l-accent",
  "border-l-[oklch(0.60_0.12_230)]",
  "border-l-[oklch(0.65_0.12_85)]",
] as const;

type LiveTeam = Extract<
  GameLiveFragment["participants"]["edges"][number]["node"],
  { __typename: "TeamInstance" }
>;

interface TeamCardProps {
  team: LiveTeam;
  gameStatus: GameStatus;
  currentUserId: string;
  knownSport: boolean;
  canLeave: boolean;
  canManageParticipants: boolean;
  participantIndex: number;
}

export function TeamCard({
  team,
  gameStatus,
  currentUserId,
  knownSport,
  canLeave,
  canManageParticipants,
  participantIndex,
}: TeamCardProps) {
  const t = useTranslations();
  const router = useRouter();
  const [isPending, send] = useChange();
  const [showRemoveTeamDialog, setShowRemoveTeamDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const leaveButtonRef = useRef<HTMLButtonElement>(null);
  const optionsButtonRef = useRef<HTMLButtonElement>(null);
  const [userToRemove, setUserToRemove] = useState<UserRef | null>(null);

  const isUserOnTeam =
    team.roster.some((u) => isUserRef(u) && u.id === currentUserId);
  const gameHasStarted =
    gameStatus === GameStatus.IN_PROGRESS || gameStatus === GameStatus.COMPLETE;

  const showJoinButton = knownSport && team.canJoin;
  const showLeaveButton = isUserOnTeam && canLeave;

  const borderColor = BORDER_COLORS[participantIndex % BORDER_COLORS.length];
  const teamName = deriveTeamName(team, t("leagues.team.unnamed"));

  if (showLeaveDialog && !showLeaveButton) setShowLeaveDialog(false);
  if (showRemoveTeamDialog && !canManageParticipants) setShowRemoveTeamDialog(false);
  if (
    userToRemove &&
    !(canManageParticipants && team.roster.some((u) => isUserRef(u) && u.id === userToRemove.id))
  ) {
    setUserToRemove(null);
  }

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
                count: team.roster.length + team.guests.length,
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
            {showJoinButton && (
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
          {team.roster.length + team.guests.length > 0 ? (
            <div className="divide-y divide-border">
              {team.roster.map((member, index) =>
                isUserRef(member) ? (
                  <RosterRow
                    key={member.id}
                    user={member}
                    isCurrentUser={member.id === currentUserId}
                    canRemove={canManageParticipants}
                    isPending={isPending}
                    onRemove={() => setUserToRemove(member)}
                  />
                ) : (
                  <NameOnlyRow
                    key={`HiddenUser:${index}`}
                    name={t("game.participants.hiddenPlayer")}
                  />
                ),
              )}
              {team.guests.map((guest) => (
                <NameOnlyRow key={`GuestParticipant:${guest.id}`} name={guest.displayName} />
              ))}
            </div>
          ) : (
            <div className="py-8 flex flex-col items-center gap-3">
              <TypographyMuted className="text-center">
                {t("game.participants.noMembersYet")}
              </TypographyMuted>
              {showJoinButton && (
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

function NameOnlyRow({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-3 py-2.5 px-1">
      <HiddenUserAvatar size="default" />
      <TypographyMuted as="span" className="truncate">
        {name}
      </TypographyMuted>
    </div>
  );
}

interface RosterRowProps {
  user: UserRef;
  isCurrentUser: boolean;
  canRemove: boolean;
  isPending: boolean;
  onRemove: () => void;
}

function RosterRow({
  user,
  isCurrentUser,
  canRemove,
  isPending,
  onRemove,
}: RosterRowProps) {
  const t = useTranslations();

  return (
    <div
      className={cn(
        "group/roster-row flex items-center gap-3 py-2.5 px-1",
        isCurrentUser && "bg-secondary rounded-md",
      )}
    >
      <UserAvatar user={user} size="default" loading="lazy" />

      <Link
        href={`/user/${user.username}`}
        className="text-sm text-foreground hover:text-primary active:text-primary transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-sm truncate"
      >
        {user.displayName}
      </Link>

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
        <ChevronRight
          className="size-3.5 text-muted-foreground [@media(hover:hover)]:hidden"
          aria-hidden="true"
        />

        {canRemove && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onRemove}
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
    </div>
  );
}
