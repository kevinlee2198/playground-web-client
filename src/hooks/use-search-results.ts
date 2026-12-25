import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import { useDebounce } from "@/hooks/use-debounce";
import { useEffect, useState } from "react";

const DELAY_MS = 300;

type UserSearchEdge = SearchUsersQuery["searchUsers"]["edges"][number];

interface UseSearchResultsReturn {
  debouncedValue: string;
  results: UserSearchEdge[];
  hasError: boolean;
  isPending: boolean;
}

interface SearchAnswer {
  query: string;
  edges: UserSearchEdge[] | null;
}

export function useSearchResults(inputValue: string, limit: number): UseSearchResultsReturn {
  const debouncedValue = useDebounce(inputValue.trim(), DELAY_MS);
  const [answer, setAnswer] = useState<SearchAnswer | null>(null);

  useEffect(() => {
    if (!debouncedValue) return;
    const search = new AbortController();
    const { signal } = search;

    void readSearchUsers({ input: { query: debouncedValue }, first: limit }, signal).then(
      (result) => {
        if (signal.aborted) return;
        setAnswer({
          query: debouncedValue,
          edges: result.kind === "loaded" ? result.data.edges : null,
        });
      },
    );

    return () => {
      search.abort();
      setAnswer(null);
    };
  }, [debouncedValue, limit]);

  const currentAnswer = answer?.query === debouncedValue ? answer : null;

  return {
    debouncedValue,
    results: currentAnswer?.edges ?? [],
    hasError: currentAnswer !== null && currentAnswer.edges === null,
    isPending: debouncedValue !== "" && currentAnswer === null,
  };
}
