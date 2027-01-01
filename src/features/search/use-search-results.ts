import { readSearchUsers } from "@/features/search/reads/read-search-users";
import type { UserSearchResultFragment } from "@/features/search/user-search-result.generated";
import { useDebounce } from "@/hooks/use-debounce";
import type { ReadResult } from "@/lib/graphql/read-for";
import { useEffect, useState } from "react";

const DELAY_MS = 300;

export interface SearchResults<TFound> {
  debouncedValue: string;
  results: { node: TFound }[];
  hasMore: boolean;
  failure: "signIn" | "failed" | null;
  isPending: boolean;
  searchAgain: () => void;
}

interface SearchAnswer<TFound> {
  query: string;
  attempt: number;
  edges: { node: TFound }[];
  hasMore: boolean;
  failure: SearchResults<TFound>["failure"];
}

interface FoundPage<TFound> {
  edges: { node: TFound }[];
  pageInfo: { hasNextPage: boolean };
}

type Search<TFound> = (
  query: string,
  limit: number,
  signal: AbortSignal,
) => Promise<ReadResult<FoundPage<TFound>>>;

export const searchUsers: Search<UserSearchResultFragment> = (query, limit, signal) =>
  readSearchUsers({ input: { query }, first: limit }, signal);

export function useSearchResults(inputValue: string, limit: number) {
  return useSearch(inputValue, limit, searchUsers);
}

export function useSearch<TFound>(
  inputValue: string,
  limit: number,
  read: Search<TFound>,
): SearchResults<TFound> {
  const debouncedValue = useDebounce(inputValue.trim(), DELAY_MS);
  const [answer, setAnswer] = useState<SearchAnswer<TFound> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => () => setAnswer(null), [debouncedValue, limit, read]);

  useEffect(() => {
    if (!debouncedValue) return;
    const search = new AbortController();
    const { signal } = search;

    void read(debouncedValue, limit, signal).then((result) => {
      if (signal.aborted) return;
      const answered = { query: debouncedValue, attempt };
      if (result.kind === "loaded") {
        const { edges, pageInfo } = result.data;
        setAnswer({ ...answered, edges, hasMore: pageInfo.hasNextPage, failure: null });
      } else {
        const failure = result.kind === "signIn" ? "signIn" : "failed";
        setAnswer({ ...answered, edges: [], hasMore: false, failure });
      }
    });

    return () => search.abort();
  }, [debouncedValue, limit, read, attempt]);

  const currentAnswer = answer?.query === debouncedValue ? answer : null;

  return {
    debouncedValue,
    results: currentAnswer?.edges ?? [],
    hasMore: currentAnswer?.hasMore ?? false,
    failure: currentAnswer?.failure ?? null,
    isPending: debouncedValue !== "" && currentAnswer?.attempt !== attempt,
    searchAgain: () => setAttempt((count) => count + 1),
  };
}
