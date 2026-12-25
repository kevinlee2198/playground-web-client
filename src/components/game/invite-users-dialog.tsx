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
import { useChange } from "@/hooks/use-change";
import { getFullName } from "@/lib/utils";
import { UserPlus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useState } from "react";
import type { GameInvitationFragment } from "./invite-users-dialog.generated";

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
  const sendChange = useChange();
  const cancelChange = useChange();
  const [isSending] = sendChange;
  const [isCancelling] = cancelChange;

  return (
    <Dialog open={open} onOpenChange={isSending || isCancelling ? undefined : onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle id={titleId}>{t("inviteUsers")}</DialogTitle>
        </DialogHeader>
        <InviteUsersPanel
          gameId={gameId}
          titleId={titleId}
          sendChange={sendChange}
          cancelChange={cancelChange}
        />
      </DialogContent>
    </Dialog>
  );
}

function InviteUsersPanel({
  gameId,
  titleId,
  sendChange: [isSending, send],
  cancelChange: [isCancelling, sendCancel],
}: {
  gameId: string;
  titleId: string;
  sendChange: ReturnType<typeof useChange>;
  cancelChange: ReturnType<typeof useChange>;
}) {
  const t = useTranslations("invitations");
  const tParticipants = useTranslations("game.participants");
  const tCommon = useTranslations("common");
  const tSearch = useTranslations("search");
  const format = useFormatter();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSearchResultFragment[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [stagedUsers, setStagedUsers] = useState<UserSearchResultFragment[]>([]);
  const [notInvited, setNotInvited] = useState<string[]>([]);
  const [existingInvitations, setExistingInvitations] = useState<
    GameInvitationFragment[]
  >([]);
  const [isLoadingInvitations, setIsLoadingInvitations] = useState(true);
  const [hasError, setHasError] = useState(false);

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
    setNotInvited([]);
    setSearchQuery("");
    setSearchResults([]);
  }

  function handleRemoveStaged(userId: string): void {
    setStagedUsers((prev) => prev.filter((u) => u.id !== userId));
  }

  function handleSend(): void {
    send(
      (owner) =>
        sendGameInvitations(
          owner,
          gameId,
          stagedUsers.map((u) => u.id),
        ),
      {
        worked: (sent) => {
          setExistingInvitations((prev) => [
            ...new Map([...prev, ...sent.invitations].map((inv) => [inv.id, inv])).values(),
          ]);
          setNotInvited(
            stagedUsers.filter((u) => sent.notInvited.includes(u.id)).map(getFullName),
          );
          setStagedUsers((prev) => prev.filter((u) => !stagedUsers.includes(u)));
        },
        readAgain: loadInvitations,
      },
    );
  }

  function handleCancelInvitation(invitationId: string): void {
    sendCancel((owner) => cancelGameInvitation(owner, invitationId), {
      worked: () =>
        setExistingInvitations((prev) =>
          prev.filter((inv) => inv.id !== invitationId),
        ),
      readAgain: loadInvitations,
    });
  }

  function renderForm(): React.ReactNode {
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
                  className="flex max-w-full items-center gap-1 pr-1"
                >
                  <span className="truncate">{name}</span>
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

        <div>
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
          <div role="status">
            {notInvited.length > 0 ? (
              <TypographyMuted className="mt-2 break-words">
                {t("notInvited", { names: format.list(notInvited) })}
              </TypographyMuted>
            ) : null}
          </div>
        </div>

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
                      <div className="min-w-0">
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

  function renderContent(): React.ReactNode {
    if (isLoadingInvitations) return null;
    if (hasError) {
      return <LoadError headingId={titleId} onRetry={loadInvitations} />;
    }
    return renderForm();
  }

  return (
    <div>
      <LoadingStatus
        loading={isLoadingInvitations}
        label={tCommon("pending.loading")}
        size="lg"
        className="py-8"
      />
      {renderContent()}
    </div>
  );
}
