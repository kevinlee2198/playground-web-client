import { searchUsers } from "@/components/search/actions";
import { useDebounce } from "@/hooks/use-debounce";
import type { UserSearchEdge } from "@/lib/types/user";
import { useCallback, useEffect, useState, useTransition } from "react";

interface UseSearchResultsOptions {
  inputValue: string;
  delay?: number;
  limit?: number;
}

interface UseSearchResultsReturn {
  debouncedValue: string;
  results: UserSearchEdge[];
  hasError: boolean;
  isPending: boolean;
  retry: () => void;
}

export function useSearchResults({
  inputValue,
  delay = 300,
  limit = 5,
}: UseSearchResultsOptions): UseSearchResultsReturn {
  const debouncedValue = useDebounce(inputValue.trim(), delay);

  const [results, setResults] = useState<UserSearchEdge[]>([]);
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const fetchResults = useCallback(
    (query: string) => {
      startTransition(async () => {
        const result = await searchUsers(query, limit).catch(() => null);
        if (result?.success) {
          setResults(result.edges ?? []);
          setHasError(false);
        } else {
          setResults([]);
          setHasError(true);
        }
      });
    },
    [limit],
  );

  const [prevDebouncedValue, setPrevDebouncedValue] = useState(debouncedValue);
  if (prevDebouncedValue !== debouncedValue) {
    setPrevDebouncedValue(debouncedValue);
    if (!debouncedValue) {
      setResults([]);
      setHasError(false);
    }
  }

  useEffect(() => {
    if (!debouncedValue) return;
    fetchResults(debouncedValue);
  }, [debouncedValue, fetchResults]);

  const retry = useCallback(() => {
    if (debouncedValue) {
      setHasError(false);
      fetchResults(debouncedValue);
    }
  }, [debouncedValue, fetchResults]);

  return { debouncedValue, results, hasError, isPending, retry };
}
