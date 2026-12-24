import { searchUsers } from "@/components/search/actions";
import { useDebounce } from "@/hooks/use-debounce";
import type { UserSearchEdge } from "@/lib/types/user";
import { useEffect, useState } from "react";

const DELAY_MS = 300;
const LIMIT = 5;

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

export function useSearchResults(inputValue: string): UseSearchResultsReturn {
  const debouncedValue = useDebounce(inputValue.trim(), DELAY_MS);
  const [answer, setAnswer] = useState<SearchAnswer | null>(null);

  useEffect(() => {
    if (!debouncedValue) return;
    let isCurrent = true;

    void searchUsers(debouncedValue, LIMIT)
      .catch(() => null)
      .then((result) => {
        if (!isCurrent) return;
        setAnswer({
          query: debouncedValue,
          edges: result?.success ? result.edges : null,
        });
      });

    return () => {
      isCurrent = false;
      setAnswer(null);
    };
  }, [debouncedValue]);

  const currentAnswer = answer?.query === debouncedValue ? answer : null;

  return {
    debouncedValue,
    results: currentAnswer?.edges ?? [],
    hasError: currentAnswer !== null && currentAnswer.edges === null,
    isPending: debouncedValue !== "" && currentAnswer === null,
  };
}
