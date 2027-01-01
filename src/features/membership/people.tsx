"use client";

import { EndOfList } from "@/components/playground/end-of-list";
import { LoadError } from "@/components/playground/load-error";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/loading-status";
import { TypographyMuted } from "@/components/ui/typography";
import { useSearch } from "@/features/search/use-search-results";
import { useNextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import { useCallback, useId, useState } from "react";
import { MemberRow, memberRowId } from "./member-row";
import type { MembersPage, PeopleOf } from "./reads/load-members";
import { readMembers } from "./reads/read-members";

const MOST_FOUND = 100;

interface PeopleProps {
  of: PeopleOf;
  firstPage: MembersPage;
}

export function People({ of, firstPage }: PeopleProps) {
  const t = useTranslations();
  const fieldId = useId();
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

  return (
    <div className="space-y-4">
      <Input
        id={fieldId}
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
          <MemberRow key={node.id} member={node} />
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
              headingId={fieldId}
              onRetry={search.searchAgain}
              isLoading={search.isPending}
              failure={search.failure}
            />
          ) : null}
        </>
      ) : (
        <EndOfList {...endOfList} headingId={memberRowId(edges.at(-1)?.node.id ?? "")} />
      )}
    </div>
  );
}
