import { searchUsers } from "@/components/search/actions";
import { useDebounce } from "@/hooks/use-debounce";
import type { UserSearchEdge } from "@/lib/types/user";
import { useCallback, useEffect, useState, useTransition } from "react";

interface UseSearchResultsOptions {
  inputValue: string;
  delay?: number;
  limit?: number;
  fallbackError: string;
}

interface UseSearchResultsReturn {
  debouncedValue: string;
  results: UserSearchEdge[];
  error: string | null;
  isPending: boolean;
  retry: () => void;
}

export function useSearchResults({
  inputValue,
  delay = 300,
  limit = 5,
  fallbackError,
}: UseSearchResultsOptions): UseSearchResultsReturn {
  const debouncedValue = useDebounce(inputValue.trim(), delay);

  const [results, setResults] = useState<UserSearchEdge[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const fetchResults = useCallback(
    (query: string) => {
      startTransition(async () => {
        const result = await searchUsers(query, limit);
        if (result.success) {
          setResults(result.edges ?? []);
          setError(null);
        } else {
          setResults([]);
          setError(result.error ?? fallbackError);
        }
      });
    },
    [limit, fallbackError],
  );

  const [prevDebouncedValue, setPrevDebouncedValue] = useState(debouncedValue);
  if (prevDebouncedValue !== debouncedValue) {
    setPrevDebouncedValue(debouncedValue);
    if (!debouncedValue) {
      setResults([]);
      setError(null);
    }
  }

  useEffect(() => {
    if (!debouncedValue) return;
    fetchResults(debouncedValue);
  }, [debouncedValue, fetchResults]);

  const retry = useCallback(() => {
    if (debouncedValue) {
      setError(null);
      fetchResults(debouncedValue);
    }
  }, [debouncedValue, fetchResults]);

  return { debouncedValue, results, error, isPending, retry };
}
