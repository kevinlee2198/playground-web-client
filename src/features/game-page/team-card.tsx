"use client";

import { AnswerCount } from "@/features/game/answers/answer-count";
import { answerGame } from "@/features/game/answers/answer-game";
import { isLeagueGame } from "@/features/game/answers/answerable-game";
import {
  moveAthlete,
  removeAthletes,
  removeSide,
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
import { ChangeQuestion } from "@/components/playground/change-question";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import type {
  GameAthleteFragment,
  GameDetailFragment,
  GameSideFragment,
} from "@/features/game/game-detail.generated";
import { ownAthlete } from "@/features/game/own-athlete";
import { sideName } from "@/features/game/score/side-name";
import type { HasNumbers } from "@/features/stats/stats-grid/use-stats-store";
import { GameAnswer, ParticipationType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { getAthletesPerSide, getFormatFromMetadata } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { MoreHorizontal, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { AddSomebody } from "./add-somebody";
import { AthleteRow } from "./athlete-row";
import { AthleteRows } from "./athlete-rows";
import { leaveQuestion } from "./leave-question";
import { focusParticipantsTitle, participantsTitle } from "./participants-title";
import { useAddAthlete } from "./use-add-athlete";

const BORDER_COLORS = [
  "border-l-primary",
  "border-l-accent",
  "border-l-[oklch(0.60_0.12_230)]",
  "border-l-[oklch(0.65_0.12_85)]",
] as const;

interface TeamCardProps {
  team: GameSideFragment;
  otherTeams: GameSideFragment[];
  game: GameDetailFragment;
  isComing: boolean;
  currentUserId: string | null;
  hasNumbers: HasNumbers;
  sideIndex: number;
}

export function TeamCard({
  team,
  otherTeams,
  game,
  isComing,
  currentUserId,
  hasNumbers,
  sideIndex,
}: TeamCardProps) {
  const {
    id: gameId,
    shareToken: token,
    canLeave,
    canAddParticipants: canManageParticipants,
    canManageSides,
  } = game;
  const { athletes, canJoin, canAnswer } = team;
  const t = useTranslations();
  const router = useRouter();
  const change = useChange();
  const [isPending, send] = change;
  const addAthlete = useAddAthlete(send);
  const [showRemoveTeamDialog, setShowRemoveTeamDialog] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const leaveButtonRef = useRef<HTMLButtonElement>(null);
  const optionsButtonRef = useRef<HTMLButtonElement>(null);

  const viewer = ownAthlete([team], currentUserId);
  const viewerOnOtherTeam = ownAthlete(otherTeams, currentUserId);

  const showLeaveButton = viewer !== undefined && canLeave;
  const isLogged = game.recording !== null;
  const losesNumbers = viewer !== undefined && hasNumbers([viewer]);

  const borderColor = BORDER_COLORS[sideIndex % BORDER_COLORS.length];
  const teamName = sideName(team, ParticipationType.TEAM, t);
  const areAnswersKnown = isComing && team.answers.notAnswered !== null;
  const cannot = (isComing && team.cannot) || [];

  if (showLeaveDialog && !showLeaveButton) setShowLeaveDialog(false);
  if (showRemoveTeamDialog && !canManageParticipants) setShowRemoveTeamDialog(false);

  function handleAnswerOnThisTeam(): void {
    send(
      (owner) => answerGame(owner, { gameId, answer: GameAnswer.IN, sideId: team.id, token }),
      {
        worked: () => {
          focusParticipantsTitle();
          router.refresh();
        },
      },
    );
  }

  function handleJoinTeam(): void {
    if (canAnswer) {
      handleAnswerOnThisTeam();
    } else if (viewerOnOtherTeam) {
      send(
        (owner) =>
          moveAthlete(owner, { athleteId: viewerOnOtherTeam.id, sideId: team.id, token }),
        { worked: focusParticipantsTitle },
      );
    } else if (currentUserId !== null) {
      addAthlete({ gameId, sideId: team.id, athlete: { userId: currentUserId }, token });
    }
  }

  function handleLeaveTeam(): void {
    if (!viewer) return;
    send((owner) => removeAthletes(owner, { gameId, athleteIds: [viewer.id] }), {
      worked: () => setShowLeaveDialog(false),
    });
  }

  function isSilent({ answer }: GameAthleteFragment): boolean {
    return areAnswersKnown && answer === null;
  }

  function handleRemoveTeam(): void {
    send((owner) => removeSide(owner, { id: team.id }), {
      worked: () => setShowRemoveTeamDialog(false),
    });
  }

  const joinButton =
    canAnswer || canJoin ? (
      <Button variant="outline" size="sm" onClick={handleJoinTeam} disabled={isPending}>
        {t(canAnswer ? "game.answers.joinThisTeam" : "game.participants.joinTeam")}
      </Button>
    ) : null;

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
                  isLogged || losesNumbers
                    ? () => setShowLeaveDialog(true)
                    : handleLeaveTeam
                }
                disabled={isPending}
              >
                {t("game.participants.leaveTeam")}
              </Button>
            )}
            {joinButton}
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

        {isComing && isLeagueGame(game) ? (
          <div className="px-4 pb-1">
            <AnswerCount
              count={team.answers}
              playing={
                areAnswersKnown ? getAthletesPerSide(getFormatFromMetadata(game.metadata)) : null
              }
            />
          </div>
        ) : null}

        <div className="px-4 pb-4">
          {athletes.length > 0 ? (
            <AthleteRows
              athletes={athletes}
              optionsOf={(athlete) => ({
                teamsToMoveTo: canManageSides ? otherTeams : [],
                canPutIn: team.canAddParticipants && isSilent(athlete),
                canTakeOff:
                  canManageParticipants || team.canAddParticipants || athlete.broughtByViewer,
              })}
              isSilent={isSilent}
              gameId={gameId}
              sideId={team.id}
              isComing={isComing}
              isLogged={isLogged}
              currentUserId={currentUserId}
              hasNumbers={hasNumbers}
              change={change}
            />
          ) : (
            <div className="py-8 flex flex-col items-center gap-3">
              <TypographyMuted className="text-center">
                {t("game.participants.noMembersYet")}
              </TypographyMuted>
              {joinButton}
            </div>
          )}

          {currentUserId !== null ? (
            <AddSomebody game={game} side={team} viewerId={currentUserId} />
          ) : null}

          {cannot.length > 0 ? (
            <div className="mt-2 border-t border-border pt-3">
              <TypographyMuted>{t("game.answers.cannot")}</TypographyMuted>
              <ul className="divide-y divide-border">
                {cannot.map(({ id, person }) => (
                  <li key={id}>
                    <AthleteRow person={person} isCurrentUser={person.user?.id === currentUserId} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      <ChangeQuestion
        open={showLeaveDialog}
        onOpenChange={setShowLeaveDialog}
        title={t("game.participants.leaveTeam")}
        description={leaveQuestion(
          {
            isLogged,
            canAddParticipants: canManageParticipants,
            losesNumbers,
            losses: t("game.participants.leaveStatsWarning"),
          },
          t,
        )}
        confirmLabel={t(isPending ? "common.pending.leaving" : "game.participants.leaveTeam")}
        onConfirm={handleLeaveTeam}
        isSending={isPending}
        finalFocus={() => leaveButtonRef.current ?? participantsTitle()}
      />

      <AlertDialog
        open={showRemoveTeamDialog}
        onOpenChange={isPending ? undefined : setShowRemoveTeamDialog}
      >
        <AlertDialogContent
          finalFocus={() => optionsButtonRef.current ?? participantsTitle()}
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
    </>
  );
}
