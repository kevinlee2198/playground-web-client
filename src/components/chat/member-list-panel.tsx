"use client";

import { addMember, leaveChat, removeMember, updateMemberRole } from "@/app/[locale]/chat/actions";
import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { EndOfList } from "@/components/playground/end-of-list";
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
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { ChatRoomRole } from "@/graphql/enums.generated";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { useMoreOfLiveList } from "@/hooks/use-more-of-live-list";
import { ChatRoomRoleBadgeVariant } from "@/lib/constants";
import type { ReadResult } from "@/lib/graphql/read-for";
import { sentenceOfError } from "@/lib/graphql-result";
import { LogOut, UserPlus } from "lucide-react";
import dynamic from "next/dynamic";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import { addMembers, type MembersChange, removeMemberOf, setRoles } from "./chat-members";
import type { ChosenPerson, MutualFollowSelectorHandle } from "./mutual-follow-selector";
import { RemoveMemberDialog } from "./remove-member-dialog";

const MutualFollowSelector = dynamic(
  () =>
    import("./mutual-follow-selector").then((m) => m.MutualFollowSelector),
  { ssr: false },
);

function canRemoveMember(currentUserRole: ChatRoomRole | null, targetRole: ChatRoomRole): boolean {
  if (currentUserRole === ChatRoomRole.OWNER && targetRole !== ChatRoomRole.OWNER) return true;
  if (currentUserRole === ChatRoomRole.ADMIN && targetRole === ChatRoomRole.MEMBER) return true;
  return false;
}

interface MembersToRead {
  members: ChatRoom["members"];
  readMoreMembers: (after: string) => Promise<ReadResult<unknown>>;
}

function MoreMembers({ members, readMoreMembers, headingId }: MembersToRead & { headingId: string }) {
  const more = useMoreOfLiveList(members.pageInfo, readMoreMembers);

  return more.hasNextPage ? <EndOfList {...more} headingId={headingId} /> : null;
}

interface MemberListPanelProps extends MembersToRead {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: string;
  currentUserId: string;
  isDirectMessage: boolean;
  onMembersChange: (change: MembersChange) => void;
  onLeft: () => void;
  currentUserRole: ChatRoomRole | null;
  viewerCan: ChatRoom["viewerCan"];
}

export function MemberListPanel({
  open,
  onOpenChange,
  roomId,
  members,
  readMoreMembers,
  currentUserId,
  isDirectMessage,
  onMembersChange,
  onLeft,
  currentUserRole,
  viewerCan,
}: MemberListPanelProps) {
  const t = useTranslations("chat.members");
  const tChat = useTranslations("chat");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const formatForViewer = useFormatForViewer();
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [chosen, setChosen] = useState<ChosenPerson[]>([]);
  const selectorRef = useRef<MutualFollowSelectorHandle>(null);
  const [isPending, startTransition] = useTransition();

  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<{
    userId: string;
    name: string;
  } | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const [transferTarget, setTransferTarget] = useState<{ userId: string; name: string } | null>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);

  const listId = useId();
  const memberRowId = (memberId: string) => `${listId}-${memberId}`;
  const lastMember = members.edges.at(-1)?.node;
  const memberUserIds = members.edges.map((edge) => edge.node.user.id);

  const handleAddDialogOpenChange = (newOpen: boolean) => {
    if (isPending) return;
    if (!newOpen) setChosen([]);
    setAddDialogOpen(newOpen);
  };

  const handleAddMembers = () => {
    if (chosen.length === 0) {
      return;
    }

    startTransition(async () => {
      const results = await Promise.all(
        chosen.map(async (person) => {
          try {
            return { person, ...(await addMember(roomId, person.id)) };
          } catch (error) {
            console.error("Error adding a member:", error);
            return { person, success: false, member: undefined, errorType: undefined };
          }
        }),
      );
      const added = results.flatMap(({ member }) => member ?? []);
      const leftOut = results.filter(({ success }) => !success);
      if (added.length > 0) onMembersChange(addMembers(added));

      if (leftOut.length === 0) {
        toast.add({ title: t("add") + " successful", type: "success" });
        setAddDialogOpen(false);
        setChosen([]);
        return;
      }

      const isRefused = leftOut.some(({ errorType }) => sentenceOfError(errorType) === "refused");
      const names = format.list(leftOut.map(({ person }) => person.displayName));
      toast.add({
        title:
          added.length > 0
            ? t("notAdded", { names })
            : tCommon(`outcomes.${isRefused ? "refused" : "failed"}`),
        type: "error",
      });
      setChosen((people) => people.filter(({ id }) => !added.some(({ user }) => user.id === id)));
      if (isRefused) selectorRef.current?.readAgain();
    });
  };

  const handleRemoveClick = (userId: string, name: string) => {
    setMemberToRemove({ userId, name });
    setRemoveDialogOpen(true);
  };

  const handleConfirmRemove = async () => {
    if (!memberToRemove) return;

    setIsRemoving(true);
    try {
      const result = await removeMember(roomId, memberToRemove.userId);

      if (result.success) {
        onMembersChange(removeMemberOf(memberToRemove.userId));
        toast.add({ title: tCommon("actions.remove") + " successful", type: "success" });
        setRemoveDialogOpen(false);
        setMemberToRemove(null);
      } else {
        toast.add({
          title: managedRoomErrorTitle(result, "removeMember"),
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error removing member:", error);
      toast.add({ title: tChat("errors.removeMember"), type: "error" });
    } finally {
      setIsRemoving(false);
    }
  };

  const managedRoomErrorTitle = (
    result: { errorType?: string; message?: string },
    fallbackKey: "removeMember" | "updateRole" | "leaveChat",
  ) =>
    result.errorType === "ManagedChatRoomError"
      ? tChat("errors.managedRoom")
      : result.message || tChat(`errors.${fallbackKey}`);

  const handleRoleChange = (userId: string, name: string, newRole: ChatRoomRole, successKey: "promoteSuccess" | "demoteSuccess") => {
    startTransition(async () => {
      const result = await updateMemberRole(roomId, userId, newRole);
      if (result.success) {
        onMembersChange(setRoles({ [userId]: newRole }));
        toast.add({ title: t(successKey, { name }), type: "success" });
      } else {
        toast.add({ title: managedRoomErrorTitle(result, "updateRole"), type: "error" });
      }
    });
  };

  const handleConfirmTransfer = () => {
    if (!transferTarget) return;
    startTransition(async () => {
      const result = await updateMemberRole(roomId, transferTarget.userId, ChatRoomRole.OWNER);
      if (result.success) {
        onMembersChange(
          setRoles({
            [transferTarget.userId]: ChatRoomRole.OWNER,
            [currentUserId]: ChatRoomRole.MEMBER,
          }),
        );
        toast.add({ title: tCommon("success.ownershipTransferred"), type: "success" });
        setTransferTarget(null);
      } else {
        toast.add({ title: managedRoomErrorTitle(result, "updateRole"), type: "error" });
      }
    });
  };

  const handleLeaveChat = () => {
    startTransition(async () => {
      const result = await leaveChat(roomId);
      if (result.success) {
        toast.add({ title: t("leaveSuccess"), type: "success" });
        setLeaveDialogOpen(false);
        onOpenChange(false);
        onLeft();
        return;
      }

      const errorMessage = result.errorType === "OwnerCannotLeaveError"
        ? t("cannotLeaveAsOwner")
        : managedRoomErrorTitle(result, "leaveChat");
      toast.add({ title: errorMessage, type: "error" });
    });
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>{t("title")}</SheetTitle>
            {!isDirectMessage && viewerCan.leave && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLeaveDialogOpen(true)}
                disabled={isPending}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {t("leaveChat")}
              </Button>
            )}
          </SheetHeader>

          <div className="mt-4 space-y-4">
            {!isDirectMessage && viewerCan.addMember && (
              <Button
                onClick={() => setAddDialogOpen(true)}
                className="w-full"
                variant="outline"
              >
                <UserPlus className="mr-2 h-4 w-4" />
                {t("add")}
              </Button>
            )}

            <ScrollArea className="h-[calc(100vh-200px)]">
              <div id={listId} className="space-y-3">
                {members.edges.map((edge) => {
                  const member = edge.node;
                  const isCurrentUser = member.user.id === currentUserId;
                  const memberName = member.user.displayName;
                  let roleLabel: string | null = null;
                  if (!isDirectMessage) {
                    roleLabel =
                      member.role === ChatRoomRole.OWNER
                        ? tCommon("labels.owner")
                        : t(`role.${member.role}`);
                  }

                  return (
                    <div
                      key={member.id}
                      id={memberRowId(member.id)}
                      className="flex flex-wrap items-center justify-between rounded-md border p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <TypographySmall className="font-medium wrap-anywhere">
                            {memberName}
                            {isCurrentUser && ` (${tCommon("labels.you")})`}
                          </TypographySmall>
                          {roleLabel ? (
                            <Badge
                              variant={ChatRoomRoleBadgeVariant[member.role]}
                            >
                              {roleLabel}
                            </Badge>
                          ) : null}
                        </div>
                        <TypographyMuted className="text-xs">
                          {t("joined", {
                            date: formatForViewer(new Date(member.joinedDate), {
                              dateStyle: "medium",
                            }),
                          })}
                        </TypographyMuted>
                      </div>

                      {!isDirectMessage && !isCurrentUser && (
                        <div className="flex flex-wrap gap-1">
                          {viewerCan.updateMemberRole && currentUserRole === ChatRoomRole.OWNER && member.role === ChatRoomRole.MEMBER && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRoleChange(member.user.id, memberName, ChatRoomRole.ADMIN, "promoteSuccess")}
                              disabled={isPending}
                            >
                              {t("promoteToAdmin")}
                            </Button>
                          )}
                          {viewerCan.updateMemberRole && currentUserRole === ChatRoomRole.OWNER && member.role === ChatRoomRole.ADMIN && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRoleChange(member.user.id, memberName, ChatRoomRole.MEMBER, "demoteSuccess")}
                                disabled={isPending}
                              >
                                {t("demoteToMember")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setTransferTarget({ userId: member.user.id, name: memberName })}
                                disabled={isPending}
                              >
                                {tCommon("actions.transferOwnership")}
                              </Button>
                            </>
                          )}
                          {viewerCan.removeMember && canRemoveMember(currentUserRole, member.role) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveClick(member.user.id, memberName)}
                              disabled={isPending}
                            >
                              {tCommon("actions.remove")}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <MoreMembers
                  members={members}
                  readMoreMembers={readMoreMembers}
                  headingId={lastMember ? memberRowId(lastMember.id) : listId}
                />
              </div>
            </ScrollArea>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={addDialogOpen} onOpenChange={handleAddDialogOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("add")}</DialogTitle>
          </DialogHeader>

          <MutualFollowSelector
            handleRef={selectorRef}
            chosen={chosen}
            onChosenChange={setChosen}
            memberUserIds={memberUserIds}
          />

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => handleAddDialogOpenChange(false)}
              disabled={isPending}
            >
              {tCommon("actions.cancel")}
            </Button>
            <Button
              onClick={handleAddMembers}
              disabled={chosen.length === 0 || isPending}
            >
              {t("add")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {memberToRemove && (
        <RemoveMemberDialog
          open={removeDialogOpen}
          onOpenChange={setRemoveDialogOpen}
          memberName={memberToRemove.name}
          onConfirm={handleConfirmRemove}
          isRemoving={isRemoving}
        />
      )}

      <AlertDialog open={!!transferTarget} onOpenChange={(open) => !open && setTransferTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tCommon("actions.transferOwnership")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("transferConfirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{tCommon("actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmTransfer} disabled={isPending}>
              {tCommon("actions.transferOwnership")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={leaveDialogOpen} onOpenChange={setLeaveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("leaveChat")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("leaveConfirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{tCommon("actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleLeaveChat} disabled={isPending}>
              {t("leaveChat")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
