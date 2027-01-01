"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { EndOfList } from "@/components/playground/end-of-list";
import { LoadError } from "@/components/playground/load-error";
import { NameForm } from "@/components/playground/name-form";
import { personName } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted } from "@/components/ui/typography";
import { useSearch } from "@/features/search/use-search-results";
import { MemberRole } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useNextPages } from "@/hooks/use-next-pages";
import { focusableHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { addMember, changeMemberRole, removeMember, renameMember } from "./actions";
import { InviteDialog } from "./invite-dialog";
import { memberMenuId, MemberRow } from "./member-row";
import type { ListedMember, MembersPage, PeopleOf } from "./reads/load-members";
import { readMembers } from "./reads/read-members";

const MOST_FOUND = 100;
const IN_A_GROUP = [MemberRole.ADMIN, MemberRole.MEMBER];
const IN_A_LEAGUE = [MemberRole.ADMIN, MemberRole.SCOREKEEPER, MemberRole.MEMBER];

export interface PeopleProps {
  of: PeopleOf;
  headingId: string;
  firstPage: MembersPage;
  canInvite: boolean;
  canAddMember: boolean;
}

export function People({ of, headingId, firstPage, canInvite, canAddMember }: PeopleProps) {
  const t = useTranslations();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<"invite" | "add" | "rename" | "remove" | null>(null);
  const [member, setMember] = useState<ListedMember | null>(null);
  const [requestId, setRequestId] = useState("");
  const [text, setText] = useState("");
  const [shownPage, setShownPage] = useState(firstPage);

  const everybody = useNextPages(firstPage, (after) => readMembers({ ...of, after }));
  const [askedOf] = useState(of);
  const findByName = useCallback(
    (nameContains: string, first: number, signal: AbortSignal) =>
      readMembers({ ...askedOf, nameContains, first }, signal),
    [askedOf],
  );
  const search = useSearch(text, MOST_FOUND, findByName);
  if (firstPage !== shownPage) {
    setShownPage(firstPage);
    search.searchAgain();
  }

  const isSearching = text.trim() !== "";
  const isWaiting = isSearching && (search.isPending || search.debouncedValue !== text.trim());
  const { edges, ...endOfList } = everybody;
  const shown = isSearching ? search.results : edges;

  const isGroup = "groupId" in of;
  const community = isGroup ? { groupId: of.groupId } : { leagueId: of.leagueId };
  const name = member ? personName(member.person, t) : "";
  const stopAsking = () => setAsked(null);
  const menuOrHeading = () =>
    document.getElementById(member ? memberMenuId(member.id) : "") ?? focusableHeading(headingId);

  function ask(about: ListedMember, question: "rename" | "remove") {
    setMember(about);
    setAsked(question);
  }

  return (
    <div className="space-y-4">
      {canInvite || canAddMember ? (
        <div className="flex flex-wrap gap-2">
          {canInvite ? (
            <Button className="min-h-11" onClick={() => setAsked("invite")}>
              {t("membership.invite")}
            </Button>
          ) : null}
          {canAddMember ? (
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                setRequestId(crypto.randomUUID());
                setAsked("add");
              }}
            >
              {t("membership.addName")}
            </Button>
          ) : null}
        </div>
      ) : null}

      <Input
        type="search"
        autoComplete="off"
        placeholder={t("membership.findByName")}
        aria-label={t("membership.findByName")}
        value={text}
        onChange={({ target }) => setText(target.value)}
        className="h-11"
      />

      <ul aria-label={t("membership.title")} className="space-y-2">
        {shown.map(({ node }) => (
          <MemberRow
            key={node.id}
            member={node}
            roles={isGroup ? IN_A_GROUP : IN_A_LEAGUE}
            headingId={headingId}
            onRole={(role) => send((owner) => changeMemberRole(owner, node.id, role))}
            onRename={() => ask(node, "rename")}
            onRemove={() => ask(node, "remove")}
          />
        ))}
      </ul>

      <div aria-live="polite">
        {shown.length === 0 && !isWaiting && !(isSearching && search.failure) ? (
          <TypographyMuted className="text-center">{t("common.labels.noResults")}</TypographyMuted>
        ) : null}
      </div>
      {isSearching ? (
        <>
          <LoadingStatus
            loading={isWaiting && shown.length === 0 && !search.failure}
            label={t("common.pending.searching")}
          />
          {search.failure ? (
            <LoadError
              headingId={headingId}
              onRetry={search.searchAgain}
              isLoading={search.isPending}
              failure={search.failure}
            />
          ) : null}
        </>
      ) : (
        <EndOfList {...endOfList} headingId={headingId} />
      )}

      <InviteDialog community={community} open={asked === "invite"} onClose={stopAsking} />

      <Dialog
        open={asked === "add"}
        onOpenChange={isSaving ? undefined : stopAsking}
        disablePointerDismissal
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("membership.addName")}</DialogTitle>
          </DialogHeader>
          <TypographyMuted>{t("membership.addNameDescription")}</TypographyMuted>
          <NameForm
            change={change}
            name=""
            submitLabel={t("membership.addName")}
            save={(owner, typed) => addMember(owner, { in: community, name: typed, requestId })}
            onClose={stopAsking}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={asked === "rename"}
        onOpenChange={isSaving ? undefined : stopAsking}
        disablePointerDismissal
      >
        <DialogContent finalFocus={menuOrHeading}>
          <DialogHeader>
            <DialogTitle>{t("membership.changeName")}</DialogTitle>
          </DialogHeader>
          {member ? (
            <NameForm
              change={change}
              name={name}
              submitLabel={t("common.actions.save")}
              save={(owner, typed) => renameMember(owner, member.id, typed)}
              onClose={stopAsking}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ChangeQuestion
        open={asked === "remove"}
        onOpenChange={stopAsking}
        title={t("membership.remove.title", { name })}
        description={t(`membership.remove.${isGroup ? "fromGroup" : "fromLeague"}`)}
        confirmLabel={t("common.actions.remove")}
        confirmVariant="destructive"
        onConfirm={() => {
          if (member) send((owner) => removeMember(owner, member.id), { worked: stopAsking });
        }}
        isSending={isSaving}
        finalFocus={menuOrHeading}
      />
    </div>
  );
}
