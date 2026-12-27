"use client";

import { MapPin, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import type { GeocodeSuggestion } from "@/lib/geocoding/types";
import type { LocationValue } from "@/lib/types/location";
import { cn } from "@/lib/utils";
import { useLocationSearch } from "./use-location-search";

interface LocationAutocompleteProps {
  value: LocationValue | null;
  onSelect: (location: LocationValue) => void;
  onClear: () => void;
  disabled?: boolean;
}

function suggestionToLocationValue(
  suggestion: GeocodeSuggestion,
): LocationValue {
  return {
    address: suggestion.address,
    coordinates: suggestion.coordinates,
    displayName: suggestion.displayName,
  };
}

function CreditLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded py-2 underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {children}
    </a>
  );
}

export function LocationAutocomplete({
  value,
  onSelect,
  onClear,
  disabled = false,
}: LocationAutocompleteProps) {
  const t = useTranslations("location");
  const tCommon = useTranslations("common");
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [searchText, setSearchText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const {
    suggestions,
    isLoading,
    error,
    hasSearched,
    search,
    clearSuggestions,
  } = useLocationSearch();

  const inputValue = isTyping ? searchText : (value?.displayName ?? "");

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const query = e.target.value;
      setSearchText(query);
      setIsTyping(true);
      setActiveIndex(-1);

      if (query.length >= 4) {
        setIsOpen(true);
        search(query);
      } else {
        setIsOpen(false);
        clearSuggestions();
      }
    },
    [search, clearSuggestions],
  );

  const handleSelect = useCallback(
    (suggestion: GeocodeSuggestion) => {
      const location = suggestionToLocationValue(suggestion);
      setIsTyping(false);
      setSearchText("");
      setIsOpen(false);
      setActiveIndex(-1);
      clearSuggestions();
      onSelect(location);
    },
    [onSelect, clearSuggestions],
  );

  const handleClear = useCallback(() => {
    setIsTyping(false);
    setSearchText("");
    setIsOpen(false);
    setActiveIndex(-1);
    clearSuggestions();
    onClear();
    inputRef.current?.focus();
  }, [onClear, clearSuggestions]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!isOpen) return;

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setActiveIndex((prev) =>
            suggestions.length === 0
              ? -1
              : Math.min(prev + 1, suggestions.length - 1),
          );
          break;
        case "ArrowUp":
          e.preventDefault();
          setActiveIndex((prev) => Math.max(prev - 1, -1));
          break;
        case "Enter":
          e.preventDefault();
          if (activeIndex >= 0 && activeIndex < suggestions.length) {
            handleSelect(suggestions[activeIndex]);
          }
          break;
      }
    },
    [isOpen, activeIndex, suggestions, handleSelect],
  );

  function closeOnEscape(e: React.KeyboardEvent) {
    if (!isOpen || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  }

  const showDropdown =
    isOpen &&
    !disabled &&
    (suggestions.length > 0 || isLoading || error !== null || hasSearched);

  const activeOptionId =
    activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  return (
    <div ref={containerRef} className="relative" onKeyDown={closeOnEscape}>
      <InputGroup>
        <InputGroupAddon align="inline-start">
          {isLoading ? (
            <Spinner />
          ) : (
            <MapPin className="size-4" aria-hidden="true" />
          )}
        </InputGroupAddon>

        <InputGroupInput
          ref={inputRef}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={t("searchPlaceholder")}
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
        />

        {value !== null && (
          <InputGroupAddon align="inline-end">
            <button
              type="button"
              aria-label={t("clear")}
              className={cn(
                "flex items-center justify-center rounded p-0.5",
                "text-muted-foreground hover:text-foreground",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                "disabled:pointer-events-none disabled:opacity-50",
              )}
              onClick={handleClear}
              disabled={disabled}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </InputGroupAddon>
        )}
      </InputGroup>

      {showDropdown && (
        <div
          className={cn(
            "absolute z-50 mt-1 w-full",
            "rounded-md border border-input bg-popover shadow-md",
            "transition-opacity duration-150",
          )}
        >
          <ul
            id={listboxId}
            role="listbox"
            aria-label={t("searchPlaceholder")}
            className="max-h-60 overflow-auto py-1"
          >
            {isLoading && suggestions.length === 0 && (
              <li
                role="option"
                aria-selected={false}
                aria-disabled="true"
                className="flex items-center gap-2 px-3 py-2"
              >
                <Spinner className="shrink-0 text-muted-foreground" />
                <TypographyMuted>{tCommon("pending.searching")}</TypographyMuted>
              </li>
            )}

            {!isLoading && error !== null && (
              <li
                role="option"
                aria-selected={false}
                aria-disabled="true"
                className="px-3 py-2"
              >
                <TypographyMuted className="text-destructive">
                  {t("error")}
                </TypographyMuted>
              </li>
            )}

            {!isLoading && error === null && suggestions.length === 0 && (
              <li
                role="option"
                aria-selected={false}
                aria-disabled="true"
                className="px-3 py-2"
              >
                <TypographyMuted>{t("noResults")}</TypographyMuted>
              </li>
            )}

            {suggestions.map((suggestion, index) => {
              const optionId = `${listboxId}-option-${index}`;
              const isActive = index === activeIndex;
              return (
                <li
                  key={suggestion.id}
                  id={optionId}
                  role="option"
                  aria-selected={isActive}
                  className={cn(
                    "touch-manipulation",
                    "cursor-pointer px-3 py-2",
                    "transition-colors duration-100",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-accent hover:text-accent-foreground",
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(suggestion);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                >
                  <TypographySmall className="block truncate font-normal leading-snug">
                    {suggestion.displayName}
                  </TypographySmall>
                </li>
              );
            })}
          </ul>

          {suggestions.length > 0 && (
            <TypographyMuted className="flex flex-wrap gap-x-1.5 border-t px-3 text-xs">
              <CreditLink href="https://www.openstreetmap.org/copyright">
                {t("credit")}
              </CreditLink>
              <span aria-hidden="true" className="py-2">·</span>
              <CreditLink href="https://www.geoapify.com/">
                {t("poweredBy")}
              </CreditLink>
            </TypographyMuted>
          )}
        </div>
      )}
    </div>
  );
}
