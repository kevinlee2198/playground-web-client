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

  const clearSuggestions = useCallback(() => {
    setSuggestions([]);
    setError(null);
    setHasSearched(false);
  }, []);

  const search = useCallback((query: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();

    if (query.length < MIN_CHARS) {
      setSuggestions([]);
      setIsLoading(false);
      setError(null);
      setHasSearched(false);
      return;
    }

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
  }, []);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    hasSearched,
    search,
    clearSuggestions,
  };
}
