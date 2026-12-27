"use client";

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
import { useChange } from "@/hooks/use-change";
import { useFormatForViewer } from "@/hooks/use-format-for-viewer";
import { useMoreOfLiveList } from "@/hooks/use-more-of-live-list";
import { ChatRoomRoleBadgeVariant } from "@/lib/constants";
import type { ReadResult } from "@/lib/graphql/read-for";
import { LogOut, UserPlus } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { addChatMembers, changeMemberRole, leaveChat, removeMember } from "./actions";
import {
  addMembers,
  type ListedMember,
  type MembersChange,
  type OpenChatRoom,
  removeMemberOf,
  setRole,
  transferOwnershipTo,
} from "./chat-members";
import type { ChosenPerson, MutualFollowSelectorHandle } from "./mutual-follow-selector";
import { RemoveMemberDialog } from "./remove-member-dialog";

const MutualFollowSelector = dynamic(
  () =>
    import("./mutual-follow-selector").then((m) => m.MutualFollowSelector),
  { ssr: false },
);

const OfferedRoleChange: Partial<
  Record<ChatRoomRole, { role: ChatRoomRole; label: "promoteToAdmin" | "demoteToMember" }>
> = {
  MEMBER: { role: ChatRoomRole.ADMIN, label: "promoteToAdmin" },
  ADMIN: { role: ChatRoomRole.MEMBER, label: "demoteToMember" },
};

function rowAround(button: HTMLElement) {
  return button.closest<HTMLElement>("[role=group]")!;
}

function firstButtonsOfOtherRows(button: HTMLElement) {
  const row = rowAround(button);
  const rows = [...row.parentElement!.querySelectorAll("[role=group]")];
  const index = rows.indexOf(row);
  const nearestFirst = [...rows.slice(index + 1), ...rows.slice(0, index).toReversed()];
  return nearestFirst.flatMap((other) => other.querySelector("button") ?? []);
}

interface MembersToRead {
  members: OpenChatRoom["members"];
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
  onReadAgain: () => void;
  canAddMember: boolean;
  canLeave: boolean;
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
  onReadAgain,
  canAddMember,
  canLeave,
}: MemberListPanelProps) {
  const t = useTranslations("chat.members");
  const tCommon = useTranslations("common");
  const formatForViewer = useFormatForViewer();
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [chosen, setChosen] = useState<ChosenPerson[]>([]);
  const selectorRef = useRef<MutualFollowSelectorHandle>(null);
  const [isPending, send] = useChange();

  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<ListedMember["user"] | null>(null);
  const [transferTarget, setTransferTarget] = useState<string | null>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const focusAfterQuestionRef = useRef<HTMLElement[]>([]);

  const titleId = useId();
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
    const userIds = chosen.map(({ id }) => id);
    send((owner) => addChatMembers(owner, roomId, userIds), {
      worked: ({ members: added }) => {
        onMembersChange(addMembers(added));
        setChosen((people) => people.filter(({ id }) => !userIds.includes(id)));
        setAddDialogOpen(false);
      },
      readAgain: () => {
        selectorRef.current?.readAgain();
        onReadAgain();
      },
    });
  };

  const readAgainAfterRefusal = () => {
    focusAfterQuestionRef.current = [];
    setRemoveDialogOpen(false);
    setTransferTarget(null);
    setLeaveDialogOpen(false);
    onReadAgain();
  };

  const focusAfterQuestion = () =>
    focusAfterQuestionRef.current.find((element) => element.isConnected) ??
    document.getElementById(titleId);

  const askToRemove = (removeButton: HTMLElement, user: ListedMember["user"]) => {
    focusAfterQuestionRef.current = [removeButton, ...firstButtonsOfOtherRows(removeButton)];
    setMemberToRemove(user);
    setRemoveDialogOpen(true);
  };

  const askToTransfer = (transferButton: HTMLElement, userId: string) => {
    focusAfterQuestionRef.current = [transferButton, rowAround(transferButton)];
    setTransferTarget(userId);
  };

  const askToLeave = (leaveButton: HTMLElement) => {
    focusAfterQuestionRef.current = [leaveButton];
    setLeaveDialogOpen(true);
  };

  const handleConfirmRemove = () => {
    if (!memberToRemove) return;
    const userId = memberToRemove.id;
    send((owner) => removeMember(owner, roomId, userId), {
      worked: () => {
        onMembersChange(removeMemberOf(userId));
        setRemoveDialogOpen(false);
      },
      readAgain: readAgainAfterRefusal,
    });
  };

  const handleRoleChange = (userId: string, role: ChatRoomRole) => {
    send((owner) => changeMemberRole(owner, { chatRoomId: roomId, userId, role }), {
      worked: () => onMembersChange(setRole(userId, role)),
      readAgain: onReadAgain,
    });
  };

  const handleConfirmTransfer = () => {
    if (!transferTarget) return;
    const input = { chatRoomId: roomId, userId: transferTarget, role: ChatRoomRole.OWNER };
    send((owner) => changeMemberRole(owner, input), {
      worked: () => {
        onMembersChange(transferOwnershipTo(transferTarget));
        setTransferTarget(null);
      },
      readAgain: readAgainAfterRefusal,
    });
  };

  const handleLeaveChat = () => {
    send((owner) => leaveChat(owner, roomId), {
      worked: () => {
        setLeaveDialogOpen(false);
        onOpenChange(false);
        onLeft();
      },
      readAgain: readAgainAfterRefusal,
    });
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle id={titleId} tabIndex={-1}>
              {t("title")}
            </SheetTitle>
            {canLeave && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(event) => askToLeave(event.currentTarget)}
                disabled={isPending}
              >
                <LogOut className="mr-2 h-4 w-4" />
                {t("leaveChat")}
              </Button>
            )}
          </SheetHeader>

          <div className="mt-4 space-y-4">
            {canAddMember && (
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
                  const roleChange = member.canChangeRole ? OfferedRoleChange[member.role] : null;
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
                      role="group"
                      aria-label={memberName}
                      tabIndex={-1}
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

                      <div className="flex flex-wrap gap-1">
                        {roleChange ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRoleChange(member.user.id, roleChange.role)}
                            disabled={isPending}
                            focusableWhenDisabled
                          >
                            {t(roleChange.label)}
                          </Button>
                        ) : null}
                        {member.canChangeRole && member.role === ChatRoomRole.ADMIN && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(event) => askToTransfer(event.currentTarget, member.user.id)}
                            disabled={isPending}
                          >
                            {tCommon("actions.transferOwnership")}
                          </Button>
                        )}
                        {member.canRemove && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(event) => askToRemove(event.currentTarget, member.user)}
                            disabled={isPending}
                          >
                            {tCommon("actions.remove")}
                          </Button>
                        )}
                      </div>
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
              focusableWhenDisabled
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
          memberName={memberToRemove.displayName}
          onConfirm={handleConfirmRemove}
          isRemoving={isPending}
          finalFocus={focusAfterQuestion}
        />
      )}

      <AlertDialog
        open={!!transferTarget}
        onOpenChange={isPending ? undefined : () => setTransferTarget(null)}
      >
        <AlertDialogContent finalFocus={focusAfterQuestion}>
          <AlertDialogHeader>
            <AlertDialogTitle>{tCommon("actions.transferOwnership")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("transferConfirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{tCommon("actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmTransfer}
              disabled={isPending}
              focusableWhenDisabled
            >
              {tCommon("actions.transferOwnership")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={leaveDialogOpen}
        onOpenChange={isPending ? undefined : setLeaveDialogOpen}
      >
        <AlertDialogContent finalFocus={focusAfterQuestion}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("leaveChat")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("leaveConfirmDescription")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{tCommon("actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleLeaveChat} disabled={isPending} focusableWhenDisabled>
              {t("leaveChat")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
