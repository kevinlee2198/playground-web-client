"use client";

import { ChangeQuestion } from "@/components/playground/change-question";
import { EndOfList } from "@/components/playground/end-of-list";
import { LoadError } from "@/components/playground/load-error";
import { NameDialog } from "@/components/playground/name-dialog";
import { personName } from "@/components/playground/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted } from "@/components/ui/typography";
import { useSearch } from "@/features/search/use-search-results";
import { MemberRole } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useNextPages } from "@/hooks/use-next-pages";
import { focusableHeading } from "@/lib/focus-heading";
import { othersNearestFirst } from "@/lib/others-nearest-first";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { addMember, changeMemberRole, removeMember, renameMember } from "./actions";
import { InviteDialog } from "./invite-dialog";
import { memberMenuId, MemberRow } from "./member-row";
import type { ListedMember, MembersPage, PeopleOf } from "./reads/load-members";
import { PEOPLE_AT_ONCE } from "./reads/people-at-once";
import { readMembers } from "./reads/read-members";
import { ShareLink } from "./share-link";

const IN_A_GROUP = [MemberRole.ADMIN, MemberRole.MEMBER];
const IN_A_LEAGUE = [MemberRole.ADMIN, MemberRole.SCOREKEEPER, MemberRole.MEMBER];

export interface PeopleProps {
  of: PeopleOf;
  headingId: string;
  firstPage: MembersPage;
  viewerMemberId: string | undefined;
  canInvite: boolean;
  canAddMember: boolean;
}

export function People({
  of,
  headingId,
  firstPage,
  viewerMemberId,
  canInvite,
  canAddMember,
}: PeopleProps) {
  const t = useTranslations();
  const change = useChange();
  const [isSaving, send] = change;
  const [asked, setAsked] = useState<"invite" | "add" | "rename" | "remove" | null>(null);
  const [member, setMember] = useState({ id: "", name: "" });
  const [nearestIds, setNearestIds] = useState<string[]>([]);
  const [requestId, setRequestId] = useState("");
  const [text, setText] = useState("");
  const [shownPage, setShownPage] = useState(firstPage);

  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readMembers({ ...of, first: PEOPLE_AT_ONCE, after }),
  );
  const [findByName] = useState(
    () => (nameContains: string, first: number, signal: AbortSignal) =>
      readMembers({ ...of, nameContains, first }, signal),
  );
  const search = useSearch(text, PEOPLE_AT_ONCE, findByName);
  if (firstPage !== shownPage) {
    setShownPage(firstPage);
    search.searchAgain();
  }

  const isSearching = text.trim() !== "";
  const isWaiting = isSearching && (search.isPending || search.debouncedValue !== text.trim());
  const searchFailure = isSearching ? search.failure : null;
  const shown = isSearching ? search.results : edges;
  const showsNobody = shown.length === 0 && !searchFailure;

  const isGroup = "groupId" in of;
  const community = isGroup ? { groupId: of.groupId } : { leagueId: of.leagueId };
  const stopAsking = () => setAsked(null);
  const nearestMenuOrHeading = () =>
    nearestIds
      .map((id) => document.getElementById(memberMenuId(id)))
      .find((menu) => menu !== null) ?? focusableHeading(headingId);

  function ask(question: "rename" | "remove", { id, person }: ListedMember) {
    const ids = shown.map(({ node }) => node.id);
    setNearestIds([id, ...othersNearestFirst(ids, id)]);
    setMember({ id, name: personName(person, t) });
    setAsked(question);
  }

  return (
    <div className="space-y-4">
      {canInvite || canAddMember ? (
        <div className="flex flex-wrap gap-2">
          {canInvite ? (
            <>
              <Button className="min-h-11" onClick={() => setAsked("invite")}>
                {t("membership.invite")}
              </Button>
              <ShareLink place={community} />
            </>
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
            isViewer={node.id === viewerMemberId}
            roles={isGroup ? IN_A_GROUP : IN_A_LEAGUE}
            headingId={headingId}
            isSaving={isSaving}
            onRole={(role) => send((owner) => changeMemberRole(owner, node.id, role))}
            onRename={() => ask("rename", node)}
            onRemove={() => ask("remove", node)}
          />
        ))}
      </ul>

      <div aria-live="polite">
        {showsNobody && !isWaiting ? (
          <TypographyMuted className="text-center">{t("common.labels.noResults")}</TypographyMuted>
        ) : null}
      </div>
      {isSearching ? (
        <>
          <LoadingStatus
            loading={showsNobody && isWaiting}
            label={t("common.pending.searching")}
          />
          {searchFailure ? (
            <LoadError
              headingId={headingId}
              onRetry={search.searchAgain}
              isLoading={search.isPending}
              failure={searchFailure}
            />
          ) : null}
        </>
      ) : (
        <EndOfList {...endOfList} headingId={headingId} />
      )}

      <InviteDialog community={community} open={asked === "invite"} onClose={stopAsking} />

      <NameDialog
        open={asked === "add"}
        title={t("membership.addName")}
        description={t("membership.addNameDescription")}
        change={change}
        name=""
        isPersonsName
        submitLabel={t("membership.addName")}
        save={(owner, name) => addMember(owner, { in: community, name, requestId })}
        onClose={stopAsking}
      />

      <NameDialog
        open={asked === "rename"}
        title={t("membership.changeName")}
        change={change}
        name={member.name}
        isPersonsName
        submitLabel={t("common.actions.save")}
        save={(owner, name) => renameMember(owner, member.id, name)}
        onClose={stopAsking}
        finalFocus={nearestMenuOrHeading}
      />

      <ChangeQuestion
        open={asked === "remove"}
        onOpenChange={stopAsking}
        title={t("membership.remove.title", { name: member.name })}
        description={t(`membership.remove.${isGroup ? "fromGroup" : "fromLeague"}`)}
        confirmLabel={t("common.actions.remove")}
        confirmVariant="destructive"
        onConfirm={() =>
          send((owner) => removeMember(owner, member.id), { worked: stopAsking })
        }
        isSending={isSaving}
        finalFocus={nearestMenuOrHeading}
      />
    </div>
  );
}
