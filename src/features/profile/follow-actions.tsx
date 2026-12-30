"use client";

import { MessageButton } from "@/features/chat/message-button";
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
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { Ban, Flag, MoreVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { blockUser } from "@/features/people/actions";
import type { FollowActionsFragment } from "./follow-actions.generated";
import { FollowButton } from "@/features/people/follow-button";
import { FollowsYouBadge } from "@/features/people/follows-you-badge";
import { ReportDialog } from "@/features/report/report-dialog";

interface FollowActionsProps {
  user: FollowActionsFragment;
}

export function FollowActions({ user }: FollowActionsProps) {
  const tProfile = useTranslations("profile");
  const tBlock = useTranslations("block");
  const tReport = useTranslations("report");
  const tCommon = useTranslations("common");
  const [isBlocking, send] = useChange();
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const router = useRouter();

  function showBlockedUsers() {
    router.replace("/settings/privacy");
    router.refresh();
  }

  function handleBlock() {
    send((owner) => blockUser(owner, user.id), {
      worked: showBlockedUsers,
      readAgain: () => setBlockDialogOpen(false),
    });
  }

  function whyNoMessage() {
    if (user.canSendMessage) return undefined;
    return user.viewerFollowsUser
      ? tProfile("messageDisabled.needsToFollowYou")
      : tProfile("messageDisabled.followEachOther");
  }

  const moreMenu = (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={tCommon("actions.moreOptions")}
            />
          }
        >
          <MoreVertical className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => setBlockDialogOpen(true)}>
            <Ban className="mr-2 h-4 w-4" />
            {tBlock("blockUser")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setReportDialogOpen(true)}>
            <Flag className="mr-2 h-4 w-4" />
            {tReport("report")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog
        open={blockDialogOpen}
        onOpenChange={isBlocking ? undefined : setBlockDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tBlock("confirmTitle", { name: user.displayName })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tBlock("confirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBlocking}>
              {tCommon("actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBlock}
              disabled={isBlocking}
              focusableWhenDisabled
            >
              {tBlock("blockUser")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ReportDialog
        open={reportDialogOpen}
        onOpenChange={setReportDialogOpen}
        reported={{ thing: "person", subject: { userId: user.id } }}
        personToBlock={{ ...user, onBlocked: showBlockedUsers }}
      />
    </>
  );

  return (
    <>
      <FollowButton user={user} onFollowChange={() => router.refresh()} />
      {user.userFollowsViewer && !user.viewerFollowsUser ? <FollowsYouBadge /> : null}
      <MessageButton userId={user.id} whyNot={whyNoMessage()} />
      {moreMenu}
    </>
  );
}
