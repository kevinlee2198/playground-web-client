"use client";

import {
  cancelGameInvitation,
  loadGameInvitations,
  sendGameInvitations,
} from "@/app/[locale]/game/invitation-actions";
import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import { LoadError } from "@/components/playground/load-error";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { TypographyMuted } from "@/components/ui/typography";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import { getFullName } from "@/lib/utils";
import {
  AlertCircle,
  Check,
  UserPlus,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type {
  GameInvitationFragment,
  InvitationSendResultFragment,
} from "./invite-users-dialog.generated";

interface InviteUsersDialogProps {
  gameId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InviteUsersDialog({
  gameId,
  open,
  onOpenChange,
}: InviteUsersDialogProps) {
  const t = useTranslations("invitations");
  const titleId = useId();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle id={titleId}>{t("inviteUsers")}</DialogTitle>
        </DialogHeader>
        <InviteUsersPanel
          gameId={gameId}
          titleId={titleId}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function InviteUsersPanel({
  gameId,
  titleId,
  onDone,
}: {
  gameId: string;
  titleId: string;
  onDone: () => void;
}) {
  const t = useTranslations("invitations");
  const tParticipants = useTranslations("game.participants");
  const tCommon = useTranslations("common");
  const tSearch = useTranslations("search");

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResultFragment[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [stagedUsers, setStagedUsers] = useState<UserSearchResultFragment[]>([]);
  const [sendResults, setSendResults] = useState<
    InvitationSendResultFragment[] | null
  >(null);
  const [existingInvitations, setExistingInvitations] = useState<
    GameInvitationFragment[]
  >([]);
  const [isLoadingInvitations, setIsLoadingInvitations] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isSending, startSending] = useTransition();
  const [isCancelling, startCancelling] = useTransition();

  const loadInvitations = useCallback(
    () =>
      loadGameInvitations(gameId)
        .catch(() => null)
        .then((result) => {
          setExistingInvitations(
            (result?.edges ?? [])
              .map((e) => e.node)
              .filter((inv) => inv.status !== GameInvitationStatus.CANCELLED),
          );
          setHasError(!result);
          setIsLoadingInvitations(false);
        }),
    [gameId],
  );

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  useEffect(() => {
    if (!searchQuery.trim()) return;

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
  }, [searchQuery]);

  const excludedIds = new Set([
    ...existingInvitations.flatMap((i) =>
      i.invitee.__typename === "User" ? [i.invitee.id] : [],
    ),
    ...stagedUsers.map((u) => u.id),
  ]);
  const filteredSearchResults = searchResults.filter(
    (u) => !excludedIds.has(u.id),
  );

  function handleSearchChange(value: string): void {
    setSearchQuery(value);
    if (!value.trim()) setSearchResults([]);
  }

  function handleStageUser(user: UserSearchResultFragment): void {
    setStagedUsers((prev) => [...prev, user]);
    setSearchQuery("");
    setSearchResults([]);
  }

  function handleRemoveStaged(userId: string): void {
    setStagedUsers((prev) => prev.filter((u) => u.id !== userId));
  }

  function handleSend(): void {
    startSending(async () => {
      const result = await sendGameInvitations(
        gameId,
        stagedUsers.map((u) => u.id),
      );
      if (result.success && result.results) {
        setSendResults(result.results);
      } else {
        toast.add({ title: result.message ?? t("errors.sendFailed"), type: "error" });
      }
    });
  }

  function handleCancelInvitation(invitationId: string): void {
    startCancelling(async () => {
      const result = await cancelGameInvitation(invitationId);
      if (result.success) {
        setExistingInvitations((prev) =>
          prev.filter((inv) => inv.id !== invitationId),
        );
        toast.add({ title: t("success.cancelled"), type: "success" });
      } else {
        toast.add({ title: result.message ?? t("errors.cancelFailed"), type: "error" });
      }
    });
  }

  function handleInviteMore(): void {
    setSendResults(null);
    setStagedUsers([]);
    setIsLoadingInvitations(true);
    void loadInvitations();
  }

  function renderResultsPhase(
    results: InvitationSendResultFragment[],
  ): React.ReactNode {
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          {results.map((result) => {
            const staged = stagedUsers.find((u) => u.id === result.userId);
            const displayName = staged ? getFullName(staged) : result.userId;
            const isSuccess =
              result.invitation !== null && result.error === null;

            return (
              <div
                key={result.userId}
                className="flex items-center gap-3 rounded-md border p-3"
              >
                {isSuccess ? (
                  <Check className="h-4 w-4 shrink-0 text-green-500" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
                )}
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-medium">{displayName}</span>
                  {!isSuccess && result.error && (
                    <p className="text-xs text-destructive">
                      {result.error.message}
                    </p>
                  )}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {isSuccess ? t("resultSuccess") : t("resultError")}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleInviteMore}
            className="flex-1"
          >
            <UserPlus className="h-4 w-4" />
            {t("inviteMore")}
          </Button>
          <Button onClick={onDone} className="flex-1">
            {tCommon("actions.done")}
          </Button>
        </div>
      </div>
    );
  }

  function renderStagingPhase(): React.ReactNode {
    return (
      <div className="space-y-4">
        {stagedUsers.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {stagedUsers.map((user) => {
              const name = getFullName(user);
              return (
                <Badge
                  key={user.id}
                  variant="secondary"
                  className="flex items-center gap-1 pr-1"
                >
                  <span>{name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveStaged(user.id)}
                    className="ml-1 rounded-full p-0.5 hover:bg-muted-foreground/20"
                    aria-label={`Remove ${name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              );
            })}
          </div>
        )}

        <div className="space-y-2">
          <div>
            <Input
              placeholder={t("searchPlaceholder")}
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
                  <button
                    key={user.id}
                    type="button"
                    className="flex w-full min-h-11 items-center justify-between rounded-md p-2 text-left hover:bg-accent"
                    onClick={() => handleStageUser(user)}
                  >
                    <div>
                      <span className="text-sm">
                        {getFullName(user)}
                      </span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        @{user.username}
                      </span>
                    </div>
                    <UserPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </ScrollArea>
          )}
          {!isSearching &&
            searchQuery.trim() &&
            filteredSearchResults.length === 0 &&
            searchResults.length === 0 && (
              <p className="py-2 text-center text-sm text-muted-foreground">
                {tSearch("noResults")}
              </p>
            )}
        </div>

        <Button
          onClick={handleSend}
          disabled={stagedUsers.length === 0 || isSending || isCancelling}
          className="w-full"
        >
          {isSending ? (
            <>
              <Spinner data-icon="inline-start" />
              {tCommon("pending.sending")}
            </>
          ) : (
            t("sendInvitations")
          )}
        </Button>

        <Separator />

        <div className="space-y-2">
          <span className="text-sm font-medium">{t("existingTitle")}</span>
          {existingInvitations.length === 0 ? (
            <p className="py-2 text-center text-sm text-muted-foreground">
              {t("noExisting")}
            </p>
          ) : (
            <ScrollArea className="max-h-[200px]">
              <div className="space-y-2">
                {existingInvitations.map((invitation) => {
                  const isAccepted =
                    invitation.status === GameInvitationStatus.ACCEPTED;
                  const invitee = invitation.invitee;
                  return (
                    <div
                      key={invitation.id}
                      className="flex items-center justify-between rounded-md border p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          {invitee.__typename === "User" ? (
                            <span className="text-sm font-medium">
                              {invitee.displayName}
                            </span>
                          ) : (
                            <TypographyMuted as="span">
                              {tParticipants("hiddenPlayer")}
                            </TypographyMuted>
                          )}
                          <Badge
                            variant={isAccepted ? "default" : "secondary"}
                          >
                            {isAccepted
                              ? t("status.ACCEPTED")
                              : t("status.PENDING")}
                          </Badge>
                        </div>
                        {invitee.__typename === "User" ? (
                          <span className="text-xs text-muted-foreground">
                            @{invitee.username}
                          </span>
                        ) : null}
                      </div>
                      {!isAccepted && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="min-h-11 min-w-11"
                          onClick={() =>
                            handleCancelInvitation(invitation.id)
                          }
                          disabled={isSending || isCancelling}
                          aria-label={t("cancelInvitation")}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          )}
        </div>
      </div>
    );
  }

  function renderPhase(): React.ReactNode {
    if (isLoadingInvitations) return null;
    if (hasError) {
      return <LoadError headingId={titleId} onRetry={loadInvitations} />;
    }
    if (sendResults !== null) return renderResultsPhase(sendResults);
    return renderStagingPhase();
  }

  return (
    <div>
      <LoadingStatus
        loading={isLoadingInvitations}
        label={tCommon("pending.loading")}
        size="lg"
        className="py-8"
      />
      {renderPhase()}
    </div>
  );
}
