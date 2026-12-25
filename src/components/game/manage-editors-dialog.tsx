"use client";

import {
  addGameEditor,
  loadGameMembers,
  removeGameEditor,
  transferGameOwnership,
} from "@/app/[locale]/game/actions";
import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import { LoadError } from "@/components/playground/load-error";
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
import { TypographyMuted } from "@/components/ui/typography";
import type { Edge } from "@/lib/graphql-connection";
import { GameRole } from "@/graphql/enums.generated";
import { getFullName } from "@/lib/utils";
import { Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "@/components/ui/toast";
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
  const [members, setMembers] = useState<Edge<GameMemberFragment>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResultFragment[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<GameMemberFragment | null>(null);
  const [transferTarget, setTransferTarget] = useState<GameMemberFragment | null>(null);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setMembers([]);
      setIsLoading(true);
      setSearchQuery("");
      setSearchResults([]);
      setIsSearching(false);
    }
  }

  const openingRef = useRef(0);

  const loadMembers = useCallback(
    (opening: number) =>
      loadGameMembers(gameId)
        .catch(() => null)
        .then((result) => {
          if (opening !== openingRef.current) return;
          setMembers(result?.members ?? []);
          setHasError(!result);
          setIsLoading(false);
        }),
    [gameId],
  );

  useEffect(() => {
    if (!open) return;
    loadMembers(openingRef.current);
    return () => {
      openingRef.current += 1;
    };
  }, [open, loadMembers]);

  useEffect(() => {
    if (!open || !searchQuery.trim()) return;

    let current = true;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const result = await readSearchUsers({
          input: { query: searchQuery.trim() },
          first: 10,
        });
        if (current && result.kind === "loaded") {
          setSearchResults(result.data.edges.map((e) => e.node));
        }
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [open, searchQuery]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (!value.trim()) setSearchResults([]);
  };

  const handleAdd = (user: UserSearchResultFragment) => {
    startTransition(async () => {
      const result = await addGameEditor(gameId, user.id);
      if (result.success && result.gameMember) {
        const newMember = result.gameMember;
        setMembers((prev) => [
          ...prev,
          { cursor: newMember.id, node: newMember },
        ]);
        setSearchQuery("");
        setSearchResults([]);
        toast.add({ title: t("success.added"), type: "success" });
      } else {
        toast.add({ title: result.message ?? t("errors.addFailed"), type: "error" });
      }
    });
  };

  const handleConfirmRemove = () => {
    if (removeTarget?.user.__typename !== "User") return;
    const userId = removeTarget.user.id;
    startTransition(async () => {
      const result = await removeGameEditor(gameId, userId);
      if (result.success) {
        setMembers((prev) =>
          prev.filter((e) => e.node.id !== removeTarget.id),
        );
        toast.add({ title: t("success.removed"), type: "success" });
        setRemoveTarget(null);
      } else {
        toast.add({ title: result.message ?? t("errors.removeFailed"), type: "error" });
      }
    });
  };

  const handleConfirmTransfer = () => {
    if (transferTarget?.user.__typename !== "User") return;
    const userId = transferTarget.user.id;
    startTransition(async () => {
      const result = await transferGameOwnership(gameId, userId);
      if (result.success) {
        toast.add({ title: tCommon("success.ownershipTransferred"), type: "success" });
        setTransferTarget(null);
        setIsLoading(true);
        await loadMembers(openingRef.current);
      } else {
        toast.add({ title: result.message ?? t("errors.transferFailed"), type: "error" });
      }
    });
  };

  const memberUserIds = new Set(
    members.flatMap((e) =>
      e.node.user.__typename === "User" ? [e.node.user.id] : [],
    ),
  );
  const filteredSearchResults = searchResults.filter(
    (u) => !memberUserIds.has(u.id),
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle id={titleId}>{t("title")}</DialogTitle>
          </DialogHeader>

          <div>
            <LoadingStatus
              loading={isLoading}
              label={tCommon("pending.loading")}
              size="lg"
              className="py-8"
            />
            {isLoading ? null : hasError ? (
              <LoadError
                headingId={titleId}
                onRetry={() => loadMembers(openingRef.current)}
              />
            ) : (
              <div className="space-y-4">
                <ScrollArea className="max-h-[300px]">
                  <div className="space-y-2">
                    {members.map((edge) => {
                      const member = edge.node;
                      const isOwner = member.role === GameRole.OWNER;
                      const user = member.user;
                      const roleLabel =
                        member.role === GameRole.OWNER
                          ? tCommon("labels.owner")
                          : t(`role.${member.role}`);

                      return (
                        <div
                          key={member.id}
                          className="flex flex-wrap items-center justify-between rounded-md border p-3"
                        >
                          <div>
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
                              {roleLabel ? (
                                <Badge variant={isOwner ? "default" : "secondary"}>
                                  {roleLabel}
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
                                onClick={() => setTransferTarget(member)}
                                disabled={isPending}
                              >
                                {tCommon("actions.transferOwnership")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t("removeEditor")}
                                onClick={() => setRemoveTarget(member)}
                                disabled={isPending}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    {!members.some(
                      (e) => e.node.role === GameRole.EDITOR,
                    ) && (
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
                      onChange={(e) => handleSearchChange(e.target.value)}
                    />
                    <LoadingStatus
                      loading={isSearching}
                      label={tCommon("pending.searching")}
                      className="mt-2 py-2"
                    />
                  </div>
                  {filteredSearchResults.length > 0 && (
                    <ScrollArea className="max-h-[200px]">
                      <div className="space-y-1">
                        {filteredSearchResults.map((user) => (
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
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAdd(user)}
                              disabled={isPending}
                            >
                              {t("addEditor")}
                            </Button>
                          </div>
                        ))}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!removeTarget}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <AlertDialogContent>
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
            >
              {t("removeEditor")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!transferTarget}
        onOpenChange={(open) => !open && setTransferTarget(null)}
      >
        <AlertDialogContent>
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
            >
              {tCommon("actions.transferOwnership")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
