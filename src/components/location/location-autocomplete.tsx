"use client";

import { MapPin, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useEffect, useId, useRef, useState } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted, TypographySmall } from "@/components/ui/typography";
import type { CoordinatesInput } from "@/graphql/inputs.generated";
import { PLACE_NAME_MAX_LENGTH } from "@/lib/constants";
import { formatPlace, type PickedPlace, placeLines } from "@/lib/place";
import { cn } from "@/lib/utils";
import { MapCredit } from "./map-credit";
import { useLocationSearch } from "./use-location-search";

const AS_TYPED = "as-typed";

interface Option {
  id: string;
  place: PickedPlace;
}

interface LocationAutocompleteProps {
  id?: string;
  "aria-describedby"?: string;
  allowsTyped?: boolean;
  near: CoordinatesInput | null;
  value: PickedPlace | null;
  onSelect: (place: PickedPlace) => void;
  onClear: () => void;
  readOnly?: boolean;
}

export function LocationAutocomplete({
  id,
  "aria-describedby": describedBy,
  allowsTyped = false,
  near,
  value,
  onSelect,
  onClear,
  readOnly = false,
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

  const { answer, isPending, search } = useLocationSearch(near);

  const shownPlace = value ? formatPlace(value) : "";
  const inputValue = typedText ?? shownPlace;
  const placeholder = allowsTyped ? t("placePlaceholder") : t("searchPlaceholder");

  const places = answer?.places.filter(({ coordinates }) => allowsTyped || coordinates) ?? [];
  const options: Option[] = places.map((place) => ({ id: JSON.stringify(place), place }));
  if (allowsTyped && typedText?.trim()) {
    options.push({ id: AS_TYPED, place: { name: typedText } });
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
    const text = e.target.value.slice(0, PLACE_NAME_MAX_LENGTH);
    setTypedText(text);
    setActiveId(null);
    setIsOpen(text.trim() !== "");
    search(text);

    if (!allowsTyped) return;
    if (text.trim() === "") {
      onClear();
    } else if (lastPicked.current && text.trim() === formatPlace(lastPicked.current)) {
      onSelect(lastPicked.current);
    } else {
      onSelect({ name: text });
    }
  }

  function showValue() {
    setTypedText(null);
    setIsOpen(false);
    setActiveId(null);
    search("");
  }

  function handleSelect({ place }: Option) {
    showValue();
    if (place.address) lastPicked.current = place;
    onSelect(place);
  }

  function handleClear() {
    showValue();
    onClear();
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showDropdown || e.nativeEvent.isComposing) return;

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

  let complaint: string | null = null;
  if (answer?.mapFailed) complaint = t("mapFailed");
  else if (answer && !isPending && places.length === 0) complaint = tCommon("labels.noResults");
  const isSearching = isPending && places.length === 0 && complaint === null;

  const showDropdown =
    isOpen && !readOnly && (options.length > 0 || isSearching || complaint !== null);

  useEffect(() => {
    if (showDropdown) dropdownRef.current?.scrollIntoView({ block: "nearest" });
  }, [showDropdown, options.length]);

  const activeOptionId =
    activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  useEffect(() => {
    if (activeOptionId) {
      document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
    }
  }, [activeOptionId]);

  const note = (isSearching || complaint) && (
    <li
      role="option"
      aria-selected={false}
      aria-disabled="true"
      className="flex items-center gap-2 px-3 py-2"
    >
      {isSearching && <Spinner className="shrink-0 text-muted-foreground" />}
      <TypographyMuted>{complaint ?? tCommon("pending.searching")}</TypographyMuted>
    </li>
  );

  return (
    <div
      ref={containerRef}
      className="relative"
      onKeyDown={closeOnEscape}
      onBlur={closeWhenFocusLeaves}
    >
      <InputGroup>
        <InputGroupAddon align="inline-start">
          {isPending ? (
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
          readOnly={readOnly}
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
              disabled={readOnly}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </InputGroupAddon>
        )}
      </InputGroup>

      <div role="status" className="sr-only">
        {showDropdown && (complaint ?? (places.length > 0 && t("found", { count: places.length })))}
      </div>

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
            {options.map((option, index) => {
              const isActive = index === activeIndex;
              const isAsTyped = option.id === AS_TYPED;
              const { title, whereabouts } = placeLines(option.place);
              return (
                <Fragment key={option.id}>
                  {isAsTyped && note}
                  <li
                    id={`${listboxId}-option-${index}`}
                    role="option"
                    aria-selected={isActive}
                    className={cn(
                      "group touch-manipulation",
                      "cursor-pointer px-3 py-2",
                      "transition-colors duration-100",
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-accent hover:text-accent-foreground",
                      isAsTyped ? "sticky -bottom-1 border-t" : allowsTyped && "scroll-mb-16",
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
                      {isAsTyped ? t("useAsTyped", { text: title }) : title}
                    </TypographySmall>
                    {whereabouts && (
                      <>
                        {" "}
                        <TypographyMuted
                          as="span"
                          className={cn(
                            "block truncate text-xs group-hover:text-accent-foreground",
                            isActive && "text-accent-foreground",
                          )}
                        >
                          {whereabouts}
                        </TypographyMuted>
                      </>
                    )}
                  </li>
                </Fragment>
              );
            })}
            {!allowsTyped && note}
          </ul>

          {places.length > 0 && <MapCredit className="border-t px-3" />}
        </div>
      )}
    </div>
  );
}
