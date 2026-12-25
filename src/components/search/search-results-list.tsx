"use client";

import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { useNextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import { SearchError } from "./search-error";
import { UserSearchResult } from "./user-search-result";

type SearchUsers = SearchUsersQuery["searchUsers"];

interface SearchResultsListProps {
  query: string;
  initialEdges: SearchUsers["edges"];
  initialPageInfo: SearchUsers["pageInfo"];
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

  const { edges, hasNextPage, isPending, failure, loadNextPage } = useNextPages(
    { edges: initialEdges, pageInfo: initialPageInfo },
    (after) => readSearchUsers({ input: { query }, first: 20, after }),
  );

  return (
    <>
      {failure !== null && <SearchError />}

      {edges.length === 0 && failure === null && (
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

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={loadNextPage}
            disabled={isPending}
            focusableWhenDisabled
          >
            {isPending && <Spinner data-icon="inline-start" />}
            {tCommon("actions.loadMore")}
          </Button>
        </div>
      )}
    </>
  );
}
