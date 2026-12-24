"use client";

import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TypographyMuted } from "@/components/ui/typography";
import { useRecentSearches } from "@/hooks/use-recent-searches";
import { useSearchResults } from "@/hooks/use-search-results";
import { getPathname, Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { RecentSearchesList } from "./recent-searches-list";
import { SearchSkeletons } from "./search-skeletons";
import { UserSearchResult } from "./user-search-result";

export function NavbarSearch() {
  const t = useTranslations("search");
  const locale = useLocale();
  const router = useRouter();
  const boxRef = useRef<HTMLInputElement>(null);

  const { recentSearches, addSearch, removeSearch, clearSearches } =
    useRecentSearches();

  const [inputValue, setInputValue] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const { debouncedValue, results, hasError, isPending } = useSearchResults({ inputValue });

  const [prevDebouncedValue, setPrevDebouncedValue] = useState(debouncedValue);
  if (prevDebouncedValue !== debouncedValue) {
    setPrevDebouncedValue(debouncedValue);
    if (debouncedValue) {
      setHighlightedIndex(-1);
    }
  }

  const showRecentSearches = !debouncedValue && recentSearches.length > 0;
  const showResults = !!debouncedValue;
  const isListShown = isOpen && (showRecentSearches || showResults);

  function addSearchAndClose() {
    if (inputValue.trim()) {
      addSearch(inputValue.trim());
    }
    setIsOpen(false);
  }

  function handleNavigateToResult(username: string) {
    addSearchAndClose();
    router.push(`/user/${username}`);
  }

  function search(query: string) {
    addSearch(query);
    router.push(`/search?q=${encodeURIComponent(query)}`);
    setIsOpen(false);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const query = String(new FormData(e.currentTarget).get("q")).trim();
    if (query) search(query);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (
      e.key === "Enter" &&
      isListShown &&
      highlightedIndex >= 0 &&
      highlightedIndex < results.length
    ) {
      e.preventDefault();
      handleNavigateToResult(results[highlightedIndex].node.username);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsOpen(true);
      setHighlightedIndex((prev) => Math.min(prev + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => Math.max(prev - 1, -1));
    }
  }

  function handleRecentSearchClick(query: string) {
    if (boxRef.current) boxRef.current.value = query;
    setInputValue(query);
    search(query);
  }

  return (
    <Popover
      open={isListShown}
      onOpenChange={(open, { reason }) => setIsOpen(open || reason === "trigger-press")}
    >
      <form action={getPathname({ href: "/search", locale })} onSubmit={handleSubmit}>
        <PopoverTrigger
          nativeButton={false}
          tabIndex={-1}
          render={
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={boxRef}
                name="q"
                placeholder={t("placeholder")}
                aria-label={t("placeholder")}
                autoComplete="off"
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setIsOpen(true);
                }}
                onKeyDown={handleKeyDown}
                onFocus={() => setIsFocused(true)}
                onBlur={() => {
                  setIsFocused(false);
                  if (!isListShown) setIsOpen(false);
                }}
                className={cn(
                  "h-9 pl-8 transition-[width] duration-[var(--duration-normal)] ease-[var(--ease-default)]",
                  isFocused ? "w-64 lg:w-96" : "w-48 lg:w-64",
                )}
              />
            </div>
          }
        />
      </form>
      <PopoverContent align="start" initialFocus={false} className="w-80 p-0">
        {isPending && <SearchSkeletons />}

        {!isPending && hasError && (
          <div role="alert" className="px-4 py-3 text-sm text-destructive">
            {t("error")}
          </div>
        )}

        {!isPending && !hasError && showResults && results.length === 0 && (
          <div className="px-4 py-4 text-center">
            <TypographyMuted>
              {t("noResultsFor", { query: debouncedValue })}
            </TypographyMuted>
            <TypographyMuted className="mt-1">
              {t("trySomethingElse")}
            </TypographyMuted>
          </div>
        )}

        {!isPending && showRecentSearches && (
          <RecentSearchesList
            searches={recentSearches}
            onSelect={handleRecentSearchClick}
            onRemove={removeSearch}
            onClearAll={clearSearches}
          />
        )}

        {!isPending && !hasError && showResults && results.length > 0 && (
          <div className="divide-y">
            {results.map((edge, index) => (
              <UserSearchResult
                key={edge.node.id}
                user={edge.node}
                isHighlighted={index === highlightedIndex}
                onClick={addSearchAndClose}
              />
            ))}

            <Link
              href={`/search?q=${encodeURIComponent(debouncedValue)}`}
              onClick={addSearchAndClose}
              className="flex items-center justify-center px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-muted"
            >
              {t("viewAllResults")}
            </Link>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
