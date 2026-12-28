"use client";

import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import { LoadMore } from "@/components/playground/load-more";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { useNextPages } from "@/hooks/use-next-pages";
import { useRouter } from "@/i18n/navigation";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { UserSearchResult, userSearchResultId } from "./user-search-result";

interface SearchResultsListProps {
  headingId: string;
  query: string;
  firstPage: SearchUsersQuery["searchUsers"];
  isAuthenticated: boolean;
}

export function SearchResultsList({
  headingId,
  query,
  firstPage,
  isAuthenticated,
}: SearchResultsListProps) {
  const t = useTranslations("search");
  const router = useRouter();
  const hasFollowChangedRef = useRef(false);

  useEffect(
    () => () => {
      // After Back, Next shows a page as it was read, which was before the change.
      if (hasFollowChangedRef.current) router.refresh();
    },
    [router],
  );

  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    firstPage,
    (after) => readSearchUsers({ input: { query }, first: 20, after }),
  );

  if (edges.length === 0) {
    return (
      <Empty className="border-none py-12">
        <EmptyHeader>
          <EmptyDescription>{t("noResults")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <div className="divide-y rounded-lg border">
        {edges.map((edge) => (
          <UserSearchResult
            key={edge.node.id}
            user={edge.node}
            isAuthenticated={isAuthenticated}
            onFollowChange={() => {
              hasFollowChangedRef.current = true;
            }}
            readAgain={() => focusHeading(headingId)}
          />
        ))}
      </div>

      {hasNextPage && (
        <LoadMore
          headingId={userSearchResultId(edges[edges.length - 1].node.id)}
          onLoadMore={loadNextPage}
          isLoading={isPending}
          failure={failure}
          className="mt-6"
        />
      )}
    </>
  );
}
