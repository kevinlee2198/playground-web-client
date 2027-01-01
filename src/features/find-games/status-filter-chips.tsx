"use client";

import type { GameStatus } from "@/graphql/enums.generated";
import { FeedStatusChoices } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

interface StatusFilterChipsProps {
  selected: GameStatus | null;
  onSelect: (status: GameStatus | null) => void;
}

export function StatusFilterChips({ selected, onSelect }: StatusFilterChipsProps) {
  const t = useTranslations("game");

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("discover.statusFilter")}>
      {FeedStatusChoices.map((status) => (
        <button
          key={status}
          type="button"
          onClick={() => onSelect(selected === status ? null : status)}
          className={cn(
            "inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium transition-colors",
            selected === status
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground hover:bg-muted/80",
          )}
          aria-pressed={selected === status}
        >
          {t(`status.${status}`)}
        </button>
      ))}
    </div>
  );
}
