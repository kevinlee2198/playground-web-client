"use client";

import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import { LoadError } from "@/components/playground/load-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty";
import { useNextPages } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { UserSearchResult, userSearchResultId } from "./user-search-result";

function LoadMoreError(props: ComponentProps<typeof LoadError>) {
  const ref = useRef<HTMLDivElement>(null);
  const takesFocus = useRef(false);

  useLayoutEffect(() => {
    if (document.activeElement === document.body) takesFocus.current = true;
    if (takesFocus.current) ref.current?.querySelector("button")?.focus();
  }, []);

  return (
    <div ref={ref}>
      <LoadError {...props} />
    </div>
  );
}

interface SearchResultsListProps {
  query: string;
  firstPage: SearchUsersQuery["searchUsers"];
  isAuthenticated: boolean;
}

export function SearchResultsList({
  query,
  firstPage,
  isAuthenticated,
}: SearchResultsListProps) {
  const t = useTranslations("search");
  const tCommon = useTranslations("common");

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
          />
        ))}
      </div>

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          {failure === null ? (
            <Button
              variant="outline"
              onClick={loadNextPage}
              disabled={isPending}
              focusableWhenDisabled
            >
              {isPending && <Spinner data-icon="inline-start" />}
              {tCommon("actions.loadMore")}
            </Button>
          ) : (
            <LoadMoreError
              headingId={userSearchResultId(edges[edges.length - 1].node.id)}
              onRetry={loadNextPage}
              isLoading={isPending}
              failure={failure}
            />
          )}
        </div>
      )}
    </>
  );
}
