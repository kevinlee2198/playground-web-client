"use client";

import { MapPin, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import type { OwnPlaceInput } from "@/graphql/inputs.generated";
import { PLACE_NAME_MAX_LENGTH } from "@/lib/constants";
import { formatPlace } from "@/lib/place";
import { cn } from "@/lib/utils";
import { MapCredit } from "./map-credit";
import { useLocationSearch } from "./use-location-search";

const AS_TYPED = "as-typed";

interface Option {
  id: string;
  label: string;
  place: OwnPlaceInput;
}

interface LocationAutocompleteProps {
  id?: string;
  "aria-describedby"?: string;
  allowsTyped?: boolean;
  value: OwnPlaceInput | null;
  onSelect: (place: OwnPlaceInput, displayName: string) => void;
  onClear: () => void;
  disabled?: boolean;
}

export function LocationAutocomplete({
  id,
  "aria-describedby": describedBy,
  allowsTyped = false,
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
  const dropdownRef = useRef<HTMLDivElement>(null);
  const lastPicked = useRef(value);

  const [typedText, setTypedText] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  const {
    suggestions,
    isLoading,
    error,
    hasSearched,
    search,
    clearSuggestions,
  } = useLocationSearch();

  const shownPlace = value ? formatPlace(value) : "";
  const inputValue = typedText ?? shownPlace;
  const placeholder = allowsTyped ? t("placePlaceholder") : t("searchPlaceholder");

  const options: Option[] = suggestions.map((suggestion) => ({
    id: suggestion.id,
    label: suggestion.displayName,
    place: {
      name: suggestion.name,
      address: suggestion.address,
      coordinates: suggestion.coordinates,
    },
  }));
  if (allowsTyped && typedText?.trim()) {
    options.push({
      id: AS_TYPED,
      label: t("useAsTyped", { text: typedText }),
      place: { name: typedText },
    });
  }
  const activeIndex = options.findIndex((option) => option.id === activeId);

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

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const text = allowsTyped ? e.target.value.slice(0, PLACE_NAME_MAX_LENGTH) : e.target.value;
    setTypedText(text);
    setActiveId(null);
    setIsOpen(allowsTyped ? text.trim() !== "" : text.length >= 4);
    search(text);

    if (!allowsTyped) return;
    if (text.trim() === "") {
      onClear();
    } else if (lastPicked.current && text.trim() === formatPlace(lastPicked.current)) {
      onSelect(lastPicked.current, text);
    } else {
      onSelect({ name: text }, text);
    }
  }

  function showValue() {
    setTypedText(null);
    setIsOpen(false);
    setActiveId(null);
    clearSuggestions();
  }

  function handleSelect({ place, label }: Option) {
    showValue();
    if (place.address) lastPicked.current = place;
    onSelect(place, label);
  }

  function handleClear() {
    showValue();
    onClear();
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showDropdown) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActiveId(options[Math.min(activeIndex + 1, options.length - 1)]?.id ?? null);
        break;
      case "ArrowUp":
        e.preventDefault();
        setActiveId(options[activeIndex - 1]?.id ?? null);
        break;
      case "Enter":
        e.preventDefault();
        if (activeIndex >= 0) {
          handleSelect(options[activeIndex]);
        } else if (allowsTyped) {
          setIsOpen(false);
        }
        break;
    }
  }

  function closeWhenFocusLeaves(e: React.FocusEvent) {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setIsOpen(false);
  }

  function closeOnEscape(e: React.KeyboardEvent) {
    if (!isOpen || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    setIsOpen(false);
    setActiveId(null);
    inputRef.current?.focus();
  }

  const showDropdown =
    isOpen &&
    !disabled &&
    (options.length > 0 || isLoading || error !== null || hasSearched);

  useEffect(() => {
    if (showDropdown) dropdownRef.current?.scrollIntoView({ block: "nearest" });
  }, [showDropdown, options.length]);

  const activeOptionId =
    activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  return (
    <div
      ref={containerRef}
      className="relative"
      onKeyDown={closeOnEscape}
      onBlur={closeWhenFocusLeaves}
    >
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
          id={id}
          aria-describedby={describedBy}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={placeholder}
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
          ref={dropdownRef}
          className={cn(
            "absolute z-50 mt-1 w-full",
            "scroll-mb-20 md:scroll-mb-2",
            "rounded-md border border-input bg-popover shadow-md",
            "transition-opacity duration-150",
          )}
        >
          <ul
            id={listboxId}
            role="listbox"
            aria-label={placeholder}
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

            {!isLoading && error === null && hasSearched && suggestions.length === 0 && (
              <li
                role="option"
                aria-selected={false}
                aria-disabled="true"
                className="px-3 py-2"
              >
                <TypographyMuted>{tCommon("labels.noResults")}</TypographyMuted>
              </li>
            )}

            {options.map((option, index) => {
              const optionId = `${listboxId}-option-${index}`;
              const isActive = index === activeIndex;
              const isAsTyped = option.id === AS_TYPED;
              return (
                <li
                  key={option.id}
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
                    isAsTyped && "sticky -bottom-1 border-t",
                    isAsTyped && !isActive && "bg-popover",
                  )}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(option);
                  }}
                >
                  <TypographySmall
                    className={cn(
                      "block font-normal leading-snug",
                      isAsTyped ? "line-clamp-2 wrap-anywhere" : "truncate",
                    )}
                  >
                    {option.label}
                  </TypographySmall>
                </li>
              );
            })}
          </ul>

          {suggestions.length > 0 && <MapCredit className="border-t px-3" />}
        </div>
      )}
    </div>
  );
}
