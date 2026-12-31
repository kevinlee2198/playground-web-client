"use client";

import {
  sendGameInvitations,
  withdrawGameInvitations,
} from "@/features/game-page/invitation-actions";
import { useCurrentUser } from "@/components/auth/current-user";
import { personName } from "@/components/playground/person";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { ChosenPeople } from "@/features/search/chosen-people";
import { PeopleSearch } from "@/features/search/people-search";
import type { UserSearchResultFragment } from "@/features/search/user-search-result.generated";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import { useChange } from "@/hooks/use-change";
import { useSearchResults } from "@/features/search/use-search-results";
import { focusHeading } from "@/lib/focus-heading";
import { getFullName } from "@/lib/utils";
import { UserPlus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Fragment, useId, useRef, useState } from "react";

interface InviteUsersDialogProps {
  game: GameDetailFragment;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InviteUsersDialog({
  game,
  open,
  onOpenChange,
}: InviteUsersDialogProps) {
  const t = useTranslations("invitations");
  const titleId = useId();
  const sendChange = useChange();
  const takeBackChange = useChange();
  const [isSending] = sendChange;
  const [isTakingBack] = takeBackChange;

  const [wasOpen, setWasOpen] = useState(open);
  const [opening, setOpening] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening((count) => count + 1);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={isSending || isTakingBack ? undefined : onOpenChange}
      disablePointerDismissal
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle id={titleId}>{t("inviteUsers")}</DialogTitle>
        </DialogHeader>
        <InviteUsersPanel
          key={opening}
          open={open}
          game={game}
          titleId={titleId}
          sendChange={sendChange}
          takeBackChange={takeBackChange}
        />
      </DialogContent>
    </Dialog>
  );
}

function InviteUsersPanel({
  open,
  game: { id: gameId, group, sides, answers },
  titleId,
  sendChange: [isSending, send],
  takeBackChange: [isTakingBack, sendTakeBack],
}: {
  open: boolean;
  game: GameDetailFragment;
  titleId: string;
  sendChange: ReturnType<typeof useChange>;
  takeBackChange: ReturnType<typeof useChange>;
}) {
  const t = useTranslations();
  const format = useFormatter();

  const [stagedUsers, setStagedUsers] = useState<UserSearchResultFragment[]>([]);
  const [notInvited, setNotInvited] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const search = useSearchResults(open ? searchQuery : "", 10);
  const searchBoxRef = useRef<HTMLInputElement>(null);

  const ownUsername = useCurrentUser()?.user?.username;
  const asked = answers.asked ?? [];
  const cannot = answers.cannot ?? [];
  const listsToTakeBackFrom = [
    { title: t("game.answers.lists.notAnswered"), athletes: asked },
    { title: t("game.answers.cannot"), athletes: group === null ? cannot : [] },
  ]
    .map(({ title, athletes }) => ({
      title,
      athletes: athletes.filter(
        ({ person }) => !person.user || person.user.username !== ownUsername,
      ),
    }))
    .filter(({ athletes }) => athletes.length > 0);
  const answerLabels = new Map(
    [
      {
        label: t("game.answers.lists.in"),
        athletes: [...sides.flatMap(({ athletes }) => athletes), ...answers.withoutSide],
      },
      { label: t("game.answers.lists.waiting"), athletes: answers.waiting ?? [] },
      { label: t("game.answers.cannot"), athletes: cannot },
      { label: t("game.answers.lists.notAnswered"), athletes: asked },
    ].flatMap(({ label, athletes }) => athletes.map(({ person }) => [person.user?.id, label])),
  );

  function focusTitleUnlessSearching(): void {
    if (document.activeElement !== searchBoxRef.current) focusHeading(titleId);
  }

  function handleStageUser(user: UserSearchResultFragment): void {
    setStagedUsers((prev) => [...prev, user]);
    setNotInvited([]);
    setSearchQuery("");
    searchBoxRef.current?.focus();
  }

  function handleRemoveStaged(userId: string): void {
    setStagedUsers((prev) => prev.filter((u) => u.id !== userId));
  }

  function handleSend(): void {
    send(
      (owner) => sendGameInvitations(owner, { gameId, userIds: stagedUsers.map(({ id }) => id) }),
      {
        worked: (sent) => {
          setNotInvited(
            stagedUsers.filter(({ id }) => sent.notInvited.includes(id)).map(getFullName),
          );
          setStagedUsers((prev) => prev.filter((user) => !stagedUsers.includes(user)));
          focusTitleUnlessSearching();
        },
        readAgain: focusTitleUnlessSearching,
      },
    );
  }

  function handleTakeBack(athleteId: string): void {
    sendTakeBack((owner) => withdrawGameInvitations(owner, { gameId, athleteIds: [athleteId] }), {
      worked: focusTitleUnlessSearching,
      readAgain: focusTitleUnlessSearching,
    });
  }

  function renderFoundPerson(user: UserSearchResultFragment): React.ReactNode {
    const answerLabel = answerLabels.get(user.id);
    const isStaged = stagedUsers.some(({ id }) => id === user.id);
    const name = (
      <div>
        <span className="text-sm">{getFullName(user)}</span>
        <span className="ml-2 text-xs text-muted-foreground">@{user.username}</span>
      </div>
    );
    return answerLabel || isStaged ? (
      <div className="flex min-h-11 items-center justify-between p-2">
        {name}
        <Badge variant="secondary">{answerLabel ?? t("invitations.chosen")}</Badge>
      </div>
    ) : (
      <button
        type="button"
        className="flex w-full min-h-11 items-center justify-between rounded-md p-2 text-left hover:bg-accent"
        onClick={() => handleStageUser(user)}
      >
        {name}
        <UserPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <ChosenPeople
        people={stagedUsers.map((user) => ({ id: user.id, name: getFullName(user) }))}
        onRemove={handleRemoveStaged}
      />

      <PeopleSearch text={searchQuery} search={search} renderPerson={renderFoundPerson}>
        <Input
          ref={searchBoxRef}
          placeholder={t("invitations.searchPlaceholder")}
          aria-label={t("invitations.searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </PeopleSearch>

      <div>
        <Button
          onClick={handleSend}
          disabled={stagedUsers.length === 0 || isSending || isTakingBack}
          className="w-full"
        >
          {isSending ? (
            <>
              <Spinner data-icon="inline-start" />
              {t("common.pending.sending")}
            </>
          ) : (
            t("invitations.sendInvitations")
          )}
        </Button>
        <div role="status">
          {notInvited.length > 0 ? (
            <TypographyMuted className="mt-2 break-words">
              {t("invitations.notInvited", { names: format.list(notInvited) })}
            </TypographyMuted>
          ) : null}
        </div>
      </div>

      {listsToTakeBackFrom.map(({ title, athletes }) => (
        <Fragment key={title}>
          <Separator />

          <div className="space-y-2">
            <TypographySmall as="h3">{title}</TypographySmall>
            <ScrollArea className="max-h-[200px]">
              <ul className="space-y-2">
                {athletes.map(({ id, person }) => {
                  const name = personName(person, t);
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-2 rounded-md border p-3"
                    >
                      <div className="min-w-0 wrap-anywhere">
                        <TypographySmall as="span" className="block">
                          {name}
                        </TypographySmall>
                        {person.user ? (
                          <TypographyMuted as="span" className="text-xs">
                            @{person.user.username}
                          </TypographyMuted>
                        ) : null}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-11 shrink-0"
                        onClick={() => handleTakeBack(id)}
                        disabled={isSending || isTakingBack}
                        aria-label={t("invitations.takeBackNamed", { name })}
                      >
                        {t("invitations.takeBack")}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </ScrollArea>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
