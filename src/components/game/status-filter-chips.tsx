"use client";

import { GameStatus } from "@/graphql/enums.generated";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

const STATUS_OPTIONS = [
  GameStatus.SCHEDULED,
  GameStatus.IN_PROGRESS,
  GameStatus.COMPLETE,
] as const;

interface StatusFilterChipsProps {
  selected: GameStatus | null;
  onSelect: (status: GameStatus | null) => void;
  disabled?: boolean;
}

export function StatusFilterChips({
  selected,
  onSelect,
  disabled = false,
}: StatusFilterChipsProps) {
  const t = useTranslations("game");

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t("discover.statusFilter")}>
      {STATUS_OPTIONS.map((status) => (
        <button
          key={status}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(selected === status ? null : status)}
          className={cn(
            "inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium transition-colors",
            selected === status
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground hover:bg-muted/80",
            disabled && "opacity-50 cursor-not-allowed",
          )}
          aria-pressed={selected === status}
        >
          {t(`status.${status}`)}
        </button>
      ))}
    </div>
  );
}
