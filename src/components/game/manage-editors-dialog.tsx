"use client";

import {
  addGameEditor,
  removeGameEditor,
  transferGameOwnership,
} from "@/app/[locale]/game/actions";
import { readGameMembers } from "@/app/api/read/game-members/read-game-members";
import { LoadError } from "@/components/playground/load-error";
import { SearchError } from "@/components/search/search-error";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/components/ui/toast";
import { TypographyMuted } from "@/components/ui/typography";
import { GameRole } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useSearchResults } from "@/hooks/use-search-results";
import { getFullName } from "@/lib/utils";
import { Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import type { GameMemberFragment } from "./manage-editors-dialog.generated";

interface ManageEditorsDialogProps {
  gameId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ManageEditorsDialog({
  gameId,
  open,
  onOpenChange,
}: ManageEditorsDialogProps) {
  const t = useTranslations("game.editors");
  const tParticipants = useTranslations("game.participants");
  const tCommon = useTranslations("common");
  const tSearch = useTranslations("search");
  const titleId = useId();
  const [members, setMembers] = useState<GameMemberFragment[] | null>(null);
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [isReadingAgain, setIsReadingAgain] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [isPending, send] = useChange();

  const [searchQuery, setSearchQuery] = useState("");
  const search = useSearchResults(open ? searchQuery : "", 10);

  const [removeTarget, setRemoveTarget] = useState<GameMemberFragment | null>(null);
  const [transferTarget, setTransferTarget] = useState<GameMemberFragment | null>(null);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setMembers(null);
      setFailure(null);
      setSearchQuery("");
    }
  }

  const questionOpenerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const reading = new AbortController();
    void readGameMembers({ gameId }, reading.signal).then((result) => {
      if (reading.signal.aborted) return;
      setIsReadingAgain(false);
      if (result.kind === "loaded") {
        setMembers(result.data.edges.map(({ node }) => node));
        setFailure(null);
      } else {
        setFailure(result.kind === "signIn" ? "signIn" : "failed");
      }
    });
    return () => reading.abort();
  }, [open, gameId, attempt]);

  const readAgain = () => {
    setIsReadingAgain(true);
    setAttempt((count) => count + 1);
  };

  const readAgainAfterRefusal = () => {
    questionOpenerRef.current = null;
    setRemoveTarget(null);
    setTransferTarget(null);
    readAgain();
  };

  const handleAdd = (user: UserSearchResultFragment) => {
    send((owner) => addGameEditor(owner, gameId, user.id), {
      worked: ({ gameMember }) => {
        setMembers((prev) => [
          ...new Map([...(prev ?? []), gameMember].map((member) => [member.id, member])).values(),
        ]);
        setSearchQuery("");
        if (isReadingAgain) readAgain();
      },
      readAgain: readAgainAfterRefusal,
    });
  };

  const handleConfirmRemove = () => {
    if (removeTarget?.user.__typename !== "User") return;
    const { id: userId } = removeTarget.user;
    send((owner) => removeGameEditor(owner, gameId, userId), {
      worked: () => {
        setMembers((prev) => prev?.filter(({ id }) => id !== removeTarget.id) ?? null);
        setRemoveTarget(null);
        if (isReadingAgain) readAgain();
      },
      readAgain: readAgainAfterRefusal,
    });
  };

  const handleConfirmTransfer = () => {
    if (transferTarget?.user.__typename !== "User") return;
    const { id: userId } = transferTarget.user;
    send((owner) => transferGameOwnership(owner, gameId, userId), {
      worked: () => {
        setTransferTarget(null);
        onOpenChange(false);
        toast.add({ title: tCommon("success.ownershipTransferred"), type: "success" });
      },
      readAgain: readAgainAfterRefusal,
    });
  };

  const focusAfterQuestion = () =>
    questionOpenerRef.current?.isConnected
      ? questionOpenerRef.current
      : document.getElementById(titleId);

  const memberRoles = new Map(
    members?.flatMap(({ user, role }) =>
      user.__typename === "User" ? [[user.id, role] as const] : [],
    ),
  );
  const roleLabel = (role: GameRole) =>
    role === GameRole.OWNER ? tCommon("labels.owner") : t(`role.${role}`);
  const searchedText = searchQuery.trim();
  const people = search.results.map(({ node }) => ({
    user: node,
    role: memberRoles.get(node.id),
  }));
  const foundNobody =
    !search.isPending &&
    !search.hasError &&
    people.length === 0 &&
    search.debouncedValue === searchedText;

  return (
    <>
      <Dialog open={open} onOpenChange={isPending ? undefined : onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle id={titleId} tabIndex={-1}>{t("title")}</DialogTitle>
          </DialogHeader>

          <div>
            <LoadingStatus
              loading={!members && !failure}
              label={tCommon("pending.loading")}
              size="lg"
              className="py-8"
            />
            {failure ? (
              <LoadError
                headingId={titleId}
                failure={failure}
                isLoading={isReadingAgain}
                onRetry={readAgain}
              />
            ) : members ? (
              <div className="space-y-4">
                <ScrollArea className="max-h-[300px]">
                  <div className="space-y-2">
                    {members.map((member) => {
                      const isOwner = member.role === GameRole.OWNER;
                      const user = member.user;
                      const label = roleLabel(member.role);

                      return (
                        <div
                          key={member.id}
                          className="flex flex-wrap items-center justify-between rounded-md border p-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {user.__typename === "User" ? (
                                <span className="text-sm font-medium">
                                  {getFullName(user)}
                                </span>
                              ) : (
                                <TypographyMuted as="span">
                                  {tParticipants("hiddenPlayer")}
                                </TypographyMuted>
                              )}
                              {label ? (
                                <Badge variant={isOwner ? "default" : "secondary"}>
                                  {label}
                                </Badge>
                              ) : null}
                            </div>
                            {user.__typename === "User" ? (
                              <span className="text-xs text-muted-foreground">
                                @{user.username}
                              </span>
                            ) : null}
                          </div>
                          {!isOwner && user.__typename === "User" ? (
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(event) => {
                                  questionOpenerRef.current = event.currentTarget;
                                  setTransferTarget(member);
                                }}
                                disabled={isPending}
                              >
                                {tCommon("actions.transferOwnership")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t("removeEditor")}
                                onClick={(event) => {
                                  questionOpenerRef.current = event.currentTarget;
                                  setRemoveTarget(member);
                                }}
                                disabled={isPending}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    {!members.some(({ role }) => role === GameRole.EDITOR) && (
                      <p className="py-2 text-center text-sm text-muted-foreground">
                        {t("noEditors")}
                      </p>
                    )}
                  </div>
                </ScrollArea>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4" />
                    <span className="text-sm font-medium">{t("addEditor")}</span>
                  </div>
                  <div>
                    <Input
                      placeholder={tSearch("placeholder")}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <LoadingStatus
                      loading={searchedText !== "" && search.isPending}
                      label={tCommon("pending.searching")}
                      className="mt-2 py-2"
                    />
                  </div>
                  {searchedText ? (
                    <>
                      {search.hasError ? <SearchError /> : null}
                      {foundNobody ? (
                        <TypographyMuted className="py-2 text-center">
                          {tSearch("noResults")}
                        </TypographyMuted>
                      ) : null}
                      {people.length > 0 && (
                        <ScrollArea className="max-h-[200px]">
                          <div className="space-y-1">
                            {people.map(({ user, role }) => (
                              <div
                                key={user.id}
                                className="flex items-center justify-between rounded-md p-2 hover:bg-accent"
                              >
                                <div>
                                  <span className="text-sm">
                                    {getFullName(user)}
                                  </span>
                                  <span className="ml-2 text-xs text-muted-foreground">
                                    @{user.username}
                                  </span>
                                </div>
                                {role ? (
                                  <Badge variant="secondary">{roleLabel(role)}</Badge>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleAdd(user)}
                                    disabled={isPending}
                                  >
                                    {t("addEditor")}
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!removeTarget}
        onOpenChange={isPending ? undefined : () => setRemoveTarget(null)}
      >
        <AlertDialogContent finalFocus={focusAfterQuestion}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("removeEditor")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("removeConfirmDescription", {
                name:
                  removeTarget?.user.__typename === "User"
                    ? getFullName(removeTarget.user)
                    : "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {tCommon("actions.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmRemove}
              disabled={isPending}
              focusableWhenDisabled
            >
              {t("removeEditor")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!transferTarget}
        onOpenChange={isPending ? undefined : () => setTransferTarget(null)}
      >
        <AlertDialogContent finalFocus={focusAfterQuestion}>
          <AlertDialogHeader>
            <AlertDialogTitle>{tCommon("actions.transferOwnership")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("transferConfirmDescription", {
                name:
                  transferTarget?.user.__typename === "User"
                    ? getFullName(transferTarget.user)
                    : "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>
              {tCommon("actions.cancel")}
            </AlertDialogCancel>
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
    </>
  );
}
