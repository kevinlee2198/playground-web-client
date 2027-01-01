"use client";

import {
  endGame,
  finalizeGameResults,
  resumeGame,
  startGame,
  unfinalizeGameResults,
} from "@/features/game-page/actions";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { isLeagueGame } from "@/features/game/answers/answerable-game";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { ReportDialog } from "@/features/report/report-dialog";
import { useChange } from "@/hooks/use-change";
import {
  CalendarCheck,
  CalendarX,
  Flag,
  Lock,
  LockOpen,
  MoreHorizontal,
  Pencil,
  Play,
  Square,
  Trash2,
  UserPlus,
  Users,
  UserX,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { CancelGameDialog } from "./cancel-game-dialog";
import { DeleteGameDialog } from "./delete-game-dialog";
import { ForfeitDialog } from "./forfeit-dialog";
import { gameStatusElement } from "./game-status";
import { InviteUsersDialog } from "./invite-users-dialog";
import { ManageEditorsDialog } from "./manage-editors-dialog";
import { ShareGame } from "./share-game";
import { StillRunsGame } from "./still-runs-game";
import { UpdateGameForm } from "./form/update-game-form";
import { canEnterScore } from "./scoreboard/score-entry";

interface GameDetailActionsProps {
  game: GameDetailFragment;
  isSignedIn: boolean;
}

export function GameDetailActions({ game, isSignedIn }: GameDetailActionsProps) {
  const t = useTranslations();
  const [isStarting, sendStart] = useChange();
  const [isEnding, sendEnd] = useChange();
  const [isResuming, sendResume] = useChange();
  const [isFinalizing, sendFinalize] = useChange();
  const [isUnfinalizing, sendUnfinalize] = useChange();
  const updateChange = useChange();
  const [isUpdating] = updateChange;
  const isSaving = isStarting || isEnding || isResuming || isFinalizing || isUnfinalizing;
  const [showEndDialog, setShowEndDialog] = useState(false);
  const endButtonRef = useRef<HTMLButtonElement>(null);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showForfeitDialog, setShowForfeitDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const [showEditorsDialog, setShowEditorsDialog] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);

  const stillRunsOpenerRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuIfOpenerIsGone = () =>
    stillRunsOpenerRef.current?.isConnected === false ? menuButtonRef.current : null;

  const isStartFixed = game.recording !== null || game.startedAt !== null;

  const canForfeit = game.canForfeit && game.sides.length === 2;

  if (showForfeitDialog && !canForfeit) setShowForfeitDialog(false);
  if (showCancelDialog && !game.canCancel) setShowCancelDialog(false);
  if (showDeleteDialog && !game.canDelete) setShowDeleteDialog(false);
  if (showInviteDialog && !game.canInvite) setShowInviteDialog(false);

  function handleStart(): void {
    sendStart((owner) => startGame(owner, game.id));
  }

  function handleEnd(): void {
    setShowEndDialog(false);
    sendEnd((owner) => endGame(owner, game.id));
  }

  function focusStatus(): void {
    gameStatusElement()?.focus();
  }

  function handleResume(): void {
    sendResume((owner) => resumeGame(owner, game.id), { worked: focusStatus });
  }

  function handleFinalize(): void {
    sendFinalize((owner) => finalizeGameResults(owner, game.id), {
      worked: () => {
        toast.add({ title: t("game.live.closedForPlayers"), type: "success" });
        focusStatus();
      },
    });
  }

  function handleUnfinalize(): void {
    sendUnfinalize((owner) => unfinalizeGameResults(owner, game.id), {
      worked: () => {
        toast.add({ title: t("game.live.openForPlayers"), type: "success" });
        focusStatus();
      },
    });
  }

  return (
    <>
      {isSignedIn && (
        <StillRunsGame
          game={game}
          isSaving={isSaving}
          onCancelGame={(event) => {
            stillRunsOpenerRef.current = event.currentTarget;
            setShowCancelDialog(true);
          }}
          onManageEditors={(event) => {
            stillRunsOpenerRef.current = event.currentTarget;
            setShowEditorsDialog(true);
          }}
        />
      )}
      {isSignedIn ? (
        <div className="mt-4 flex items-center gap-2">
          {game.canStart && (
            <Button
              onClick={handleStart}
              disabled={isSaving}
              variant={canEnterScore(game) ? "outline" : "default"}
              className="flex-1 md:flex-none w-full min-h-11 md:w-auto"
            >
              <Play className="mr-2 h-4 w-4" />
              {isStarting ? t("game.actions.starting") : t("game.actions.start")}
            </Button>
          )}
          {game.canEnd && (
            <Button
              ref={endButtonRef}
              onClick={() => setShowEndDialog(true)}
              disabled={isSaving}
              className="flex-1 md:flex-none w-full min-h-11 md:w-auto"
            >
              <Square className="mr-2 h-4 w-4" />
              {t("game.actions.end")}
            </Button>
          )}
          {game.canResume && (
            <Button
              onClick={handleResume}
              disabled={isSaving}
              className="flex-1 md:flex-none w-full min-h-11 md:w-auto"
            >
              <CalendarCheck className="mr-2 h-4 w-4" />
              {t("game.actions.resume")}
            </Button>
          )}

          <ShareGame game={game} />

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  ref={menuButtonRef}
                  variant="outline"
                  size="icon"
                  disabled={isSaving}
                  aria-label={t("common.actions.moreOptions")}
                  className="ml-auto min-h-11 min-w-11"
                />
              }
            >
              <MoreHorizontal className="h-4 w-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {game.canUpdate && (
                <DropdownMenuItem onClick={() => setShowUpdateDialog(true)}>
                  <Pencil className="h-4 w-4" />
                  {t("game.actions.edit")}
                </DropdownMenuItem>
              )}
              {game.canInvite && (
                <DropdownMenuItem onClick={() => setShowInviteDialog(true)}>
                  <UserPlus className="h-4 w-4" />
                  {t("invitations.inviteUsers")}
                </DropdownMenuItem>
              )}
              {game.canUnfinalizeResults && (
                <DropdownMenuItem onClick={handleUnfinalize} disabled={isSaving}>
                  <LockOpen className="h-4 w-4" />
                  {isUnfinalizing ? t("game.actions.unfinalizing") : t("game.actions.unfinalizeResults")}
                </DropdownMenuItem>
              )}
              {game.canFinalizeResults && (
                <DropdownMenuItem onClick={handleFinalize} disabled={isSaving}>
                  <Lock className="h-4 w-4" />
                  {isFinalizing ? t("game.actions.finalizing") : t("game.actions.finalizeResults")}
                </DropdownMenuItem>
              )}
              {game.canManageEditors && (
                <DropdownMenuItem onClick={() => setShowEditorsDialog(true)}>
                  <Users className="h-4 w-4" />
                  {t("game.editors.title")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => setShowReportDialog(true)}>
                <Flag className="h-4 w-4" />
                {t("report.report")}
              </DropdownMenuItem>
              {(canForfeit || game.canCancel || game.canDelete) && <DropdownMenuSeparator />}
              {canForfeit && (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setShowForfeitDialog(true)}
                >
                  <UserX className="h-4 w-4" />
                  {t("game.result.forfeit")}
                </DropdownMenuItem>
              )}
              {game.canCancel && (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setShowCancelDialog(true)}
                >
                  <CalendarX className="h-4 w-4" />
                  {t("game.actions.cancel")}
                </DropdownMenuItem>
              )}
              {game.canDelete && (
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  {t("game.actions.delete")}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : (
        <ShareGame game={game} className="mt-4" />
      )}

      <AlertDialog open={showEndDialog || isEnding} onOpenChange={setShowEndDialog}>
        <AlertDialogContent
          finalFocus={() =>
            endButtonRef.current ??
            gameStatusElement() ??
            document.getElementById("main-content")
          }
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("game.endConfirmation.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("game.endConfirmation.description")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isEnding}>
              {t("common.actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleEnd}
              disabled={isEnding}
              focusableWhenDisabled
            >
              {isEnding ? t("game.actions.ending") : t("game.actions.end")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CancelGameDialog
        gameId={game.id}
        open={showCancelDialog}
        onOpenChange={setShowCancelDialog}
        finalFocus={menuIfOpenerIsGone}
      />

      {game.sides.length === 2 && (
        <ForfeitDialog game={game} open={showForfeitDialog} onOpenChange={setShowForfeitDialog} />
      )}

      <DeleteGameDialog
        gameId={game.id}
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
      />

      <ManageEditorsDialog
        game={game}
        open={showEditorsDialog}
        onOpenChange={setShowEditorsDialog}
        finalFocus={menuIfOpenerIsGone}
      />

      <InviteUsersDialog
        game={game}
        open={showInviteDialog}
        onOpenChange={setShowInviteDialog}
      />

      <ReportDialog
        open={showReportDialog}
        onOpenChange={setShowReportDialog}
        reported={{
          thing: "game",
          subject: { gameId: game.id },
          shareToken: game.shareToken,
        }}
      />

      <Dialog
        open={showUpdateDialog}
        onOpenChange={isUpdating ? undefined : setShowUpdateDialog}
        disablePointerDismissal
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("game.actions.edit")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("game.actions.edit")}
            </DialogDescription>
          </DialogHeader>
          <UpdateGameForm
            change={updateChange}
            gameId={game.id}
            isRecorded={game.recording !== null}
            home={game}
            canSetVisibility={game.canSetVisibility}
            canChangeGroup={game.canChangeGroup}
            canLimitPlaces={!isLeagueGame(game) && !isStartFixed}
            isStartFixed={isStartFixed}
            currentLocalStart={game.localStart}
            currentDescription={game.description}
            metadata={game.metadata}
            sportType={game.sportType}
            currentPlaces={game.places}
            inCount={game.answers.count.in}
            currentPlace={game.place}
            currentCourt={game.court}
            currentVisibility={game.visibility}
            currentStatEntryMode={game.statEntryMode}
            onSuccess={() => setShowUpdateDialog(false)}
            onCancel={() => setShowUpdateDialog(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
