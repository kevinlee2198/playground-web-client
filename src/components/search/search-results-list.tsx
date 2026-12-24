"use client";

import { searchUsers } from "@/components/search/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import type { SearchPageInfo, UserSearchEdge } from "@/lib/types/user";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { SearchError } from "./search-error";
import { UserSearchResult } from "./user-search-result";

interface SearchResultsListProps {
  query: string;
  initialEdges: UserSearchEdge[];
  initialPageInfo: SearchPageInfo | null;
  isAuthenticated: boolean;
}

export function SearchResultsList({
  query,
  initialEdges,
  initialPageInfo,
  isAuthenticated,
}: SearchResultsListProps) {
  const t = useTranslations("search");
  const tCommon = useTranslations("common");

  const [edges, setEdges] = useState(initialEdges);
  const [pageInfo, setPageInfo] = useState(initialPageInfo);
  const [hasError, setHasError] = useState(false);
  const [isLoadingMore, startLoadMore] = useTransition();

  function handleLoadMore() {
    if (!pageInfo?.endCursor) return;
    startLoadMore(async () => {
      const result = await searchUsers(
        query,
        20,
        pageInfo.endCursor!,
      ).catch(() => null);
      if (result?.success) {
        setEdges((prev) => [...prev, ...(result.edges ?? [])]);
        setPageInfo(result.pageInfo ?? null);
        setHasError(false);
      } else {
        setHasError(true);
      }
    });
  }

  return (
    <>
      {hasError && <SearchError />}

      {edges.length === 0 && !hasError && (
        <Empty className="border-none py-12">
          <EmptyHeader>
            <EmptyDescription>{t("noResults")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {edges.length > 0 && (
        <div className="divide-y rounded-lg border">
          {edges.map((edge) => (
            <UserSearchResult
              key={edge.node.id}
              user={edge.node}
              isAuthenticated={isAuthenticated}
            />
          ))}
        </div>
      )}

      {pageInfo?.hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
            focusableWhenDisabled
          >
            {isLoadingMore && <Spinner data-icon="inline-start" />}
            {tCommon("actions.loadMore")}
          </Button>
        </div>
      )}
    </>
  );
}
