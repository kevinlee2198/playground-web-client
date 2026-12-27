"use client";

import type {
  GeocodeSearchResponse,
  GeocodeSuggestion,
} from "@/lib/geocoding/types";
import { useCallback, useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 500;
const MIN_CHARS = 4;

interface UseLocationSearchResult {
  suggestions: GeocodeSuggestion[];
  isLoading: boolean;
  error: string | null;
  hasSearched: boolean;
  search: (query: string) => void;
  clearSuggestions: () => void;
}

export function useLocationSearch(): UseLocationSearchResult {
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cancelSearch = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();
  }, []);

  const clearSuggestions = useCallback(() => {
    cancelSearch();
    setSuggestions([]);
    setIsLoading(false);
    setError(null);
    setHasSearched(false);
  }, [cancelSearch]);

  const search = useCallback((query: string) => {
    if (query.length < MIN_CHARS) {
      clearSuggestions();
      return;
    }

    cancelSearch();

    setError(null);

    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setIsLoading(true);

      try {
        const params = new URLSearchParams({ q: query });
        const response = await fetch(`/api/geocode/search?${params}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          setError("error");
          setSuggestions([]);
          return;
        }

        const data: GeocodeSearchResponse = await response.json();
        setSuggestions(data.suggestions ?? []);
        setError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("error");
        setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setHasSearched(true);
        }
      }
    }, DEBOUNCE_MS);
  }, [cancelSearch, clearSuggestions]);

  useEffect(() => cancelSearch, [cancelSearch]);

  return {
    suggestions,
    isLoading,
    error,
    hasSearched,
    search,
    clearSuggestions,
  };
}
