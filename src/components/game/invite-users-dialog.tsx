"use client";

import {
  cancelGameInvitation,
  sendGameInvitations,
} from "@/app/[locale]/game/invitation-actions";
import { readGameInvitations } from "@/app/api/read/game-invitations/read-game-invitations";
import { LoadError } from "@/components/playground/load-error";
import { SearchError } from "@/components/search/search-error";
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
import { useSearchResults } from "@/hooks/use-search-results";
import { focusHeading } from "@/lib/focus-heading";
import { getFullName } from "@/lib/utils";
import { UserPlus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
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

  const [wasOpen, setWasOpen] = useState(open);
  const [opening, setOpening] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((count) => count + 1);
  }

  return (
    <Dialog open={open} onOpenChange={isSending || isCancelling ? undefined : onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle id={titleId}>{t("inviteUsers")}</DialogTitle>
        </DialogHeader>
        <InviteUsersPanel
          key={opening}
          open={open}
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
  open,
  gameId,
  titleId,
  sendChange: [isSending, send],
  cancelChange: [isCancelling, sendCancel],
}: {
  open: boolean;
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

  const [invitations, setInvitations] = useState<GameInvitationFragment[] | null>(null);
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [isReadingAgain, setIsReadingAgain] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [stagedUsers, setStagedUsers] = useState<UserSearchResultFragment[]>([]);
  const [notInvited, setNotInvited] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const search = useSearchResults(open ? searchQuery : "", 10);
  const searchBoxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const reading = new AbortController();
    void readGameInvitations({ gameId }, reading.signal).then((result) => {
      if (reading.signal.aborted) return;
      setIsReadingAgain(false);
      if (result.kind === "loaded") {
        const { pending, accepted } = result.data;
        setInvitations([...pending.edges, ...accepted.edges].map(({ node }) => node));
        setFailure(null);
      } else {
        setFailure(result.kind === "signIn" ? "signIn" : "failed");
      }
    });
    return () => reading.abort();
  }, [gameId, attempt]);

  function readAgain(): void {
    setIsReadingAgain(true);
    setAttempt((count) => count + 1);
  }

  function readAgainAfterRefusal(): void {
    if (document.activeElement !== searchBoxRef.current) focusHeading(titleId);
    readAgain();
  }

  const invitationStatuses = new Map(
    invitations?.flatMap(({ invitee, status }) =>
      invitee.__typename === "User" ? [[invitee.id, status] as const] : [],
    ),
  );
  const stagedIds = new Set(stagedUsers.map(({ id }) => id));
  const searchedText = searchQuery.trim();
  const people = search.results.map(({ node }) => ({
    user: node,
    status: invitationStatuses.get(node.id),
    isStaged: stagedIds.has(node.id),
  }));
  const foundNobody =
    !search.isPending &&
    !search.hasError &&
    people.length === 0 &&
    search.debouncedValue === searchedText;

  function handleStageUser(user: UserSearchResultFragment): void {
    setStagedUsers((prev) => [...prev, user]);
    setNotInvited([]);
    setSearchQuery("");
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
          setInvitations((prev) => [
            ...new Map([...(prev ?? []), ...sent.invitations].map((inv) => [inv.id, inv])).values(),
          ]);
          setNotInvited(
            stagedUsers.filter((u) => sent.notInvited.includes(u.id)).map(getFullName),
          );
          setStagedUsers((prev) => prev.filter((u) => !stagedUsers.includes(u)));
          if (isReadingAgain) readAgain();
        },
        readAgain: readAgainAfterRefusal,
      },
    );
  }

  function handleCancelInvitation(invitationId: string): void {
    sendCancel((owner) => cancelGameInvitation(owner, invitationId), {
      worked: () => {
        setInvitations((prev) => prev?.filter((inv) => inv.id !== invitationId) ?? null);
        if (isReadingAgain) readAgain();
      },
      readAgain: readAgainAfterRefusal,
    });
  }

  function renderStatus(status: GameInvitationStatus): React.ReactNode {
    const isAccepted = status === GameInvitationStatus.ACCEPTED;
    return (
      <Badge variant={isAccepted ? "default" : "secondary"}>
        {isAccepted ? t("status.ACCEPTED") : t("status.PENDING")}
      </Badge>
    );
  }

  function renderForm(sentInvitations: GameInvitationFragment[]): React.ReactNode {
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
              ref={searchBoxRef}
              placeholder={t("searchPlaceholder")}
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
                    {people.map(({ user, status, isStaged }) => {
                      const name = (
                        <div>
                          <span className="text-sm">{getFullName(user)}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            @{user.username}
                          </span>
                        </div>
                      );
                      return status || isStaged ? (
                        <div
                          key={user.id}
                          className="flex min-h-11 items-center justify-between p-2"
                        >
                          {name}
                          {status ? (
                            renderStatus(status)
                          ) : (
                            <Badge variant="secondary">{t("chosen")}</Badge>
                          )}
                        </div>
                      ) : (
                        <button
                          key={user.id}
                          type="button"
                          className="flex w-full min-h-11 items-center justify-between rounded-md p-2 text-left hover:bg-accent"
                          onClick={() => handleStageUser(user)}
                        >
                          {name}
                          <UserPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </>
          ) : null}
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
          {sentInvitations.length === 0 ? (
            <p className="py-2 text-center text-sm text-muted-foreground">
              {t("noExisting")}
            </p>
          ) : (
            <ScrollArea className="max-h-[200px]">
              <div className="space-y-2">
                {sentInvitations.map((invitation) => {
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
                          {renderStatus(invitation.status)}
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
    if (failure) {
      return (
        <LoadError
          headingId={titleId}
          failure={failure}
          isLoading={isReadingAgain}
          onRetry={readAgain}
        />
      );
    }
    return invitations && renderForm(invitations);
  }

  return (
    <div>
      <LoadingStatus
        loading={!invitations && !failure}
        label={tCommon("pending.loading")}
        size="lg"
        className="py-8"
      />
      {renderContent()}
    </div>
  );
}
