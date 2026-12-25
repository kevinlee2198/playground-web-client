import { readSearchUsers } from "@/app/api/read/search-users/read-search-users";
import type { SearchUsersQuery } from "@/app/api/read/search-users/search-users.generated";
import { useDebounce } from "@/hooks/use-debounce";
import { useEffect, useState } from "react";

const DELAY_MS = 300;

type UserSearchEdge = SearchUsersQuery["searchUsers"]["edges"][number];

interface UseSearchResultsReturn {
  debouncedValue: string;
  results: UserSearchEdge[];
  failure: "signIn" | "failed" | null;
  isPending: boolean;
  searchAgain: () => void;
}

interface SearchAnswer {
  query: string;
  attempt: number;
  edges: UserSearchEdge[];
  failure: UseSearchResultsReturn["failure"];
}

export function useSearchResults(inputValue: string, limit: number): UseSearchResultsReturn {
  const debouncedValue = useDebounce(inputValue.trim(), DELAY_MS);
  const [answer, setAnswer] = useState<SearchAnswer | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => () => setAnswer(null), [debouncedValue, limit]);

  useEffect(() => {
    if (!debouncedValue) return;
    const search = new AbortController();
    const { signal } = search;

    void readSearchUsers({ input: { query: debouncedValue }, first: limit }, signal).then(
      (result) => {
        if (signal.aborted) return;
        const answered = { query: debouncedValue, attempt };
        if (result.kind === "loaded") {
          setAnswer({ ...answered, edges: result.data.edges, failure: null });
        } else {
          const failure = result.kind === "signIn" ? "signIn" : "failed";
          setAnswer({ ...answered, edges: [], failure });
        }
      },
    );

    return () => search.abort();
  }, [debouncedValue, limit, attempt]);

  const currentAnswer = answer?.query === debouncedValue ? answer : null;

  return {
    debouncedValue,
    results: currentAnswer?.edges ?? [],
    failure: currentAnswer?.failure ?? null,
    isPending: debouncedValue !== "" && currentAnswer?.attempt !== attempt,
    searchAgain: () => setAttempt((count) => count + 1),
  };
}
