"use client";

import { SportIcon } from "@/components/game/sport-icon";
import type { SportType } from "@/graphql/enums.generated";
import { getSportBgClass, getSportFgClass, isKnownSport } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";

const sizeStyles = {
  sm: { padding: "px-2 py-0.5", font: "text-xs" },
  md: { padding: "px-2.5 py-1", font: "text-sm" },
  lg: { padding: "px-3 py-1.5", font: "text-base" },
};

interface SportBadgeProps {
  sportType: SportType;
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

export function SportBadge({
  sportType,
  size = "md",
  showLabel = false,
  className,
}: SportBadgeProps) {
  const t = useTranslations();
  if (!isKnownSport(sportType)) return null;

  const label = t(`sports.${sportType}`);
  const styles = sizeStyles[size];

  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex items-center justify-center rounded-full",
        styles.padding,
        styles.font,
        getSportBgClass(sportType),
        getSportFgClass(sportType),
        className,
      )}
    >
      <SportIcon sportType={sportType} size={size} />
      {showLabel ? <span className="ml-1">{label}</span> : null}
    </span>
  );
}
