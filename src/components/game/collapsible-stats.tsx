"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { TypographyH3, TypographyH4, TypographyMuted } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface CollapsibleStatsProps {
  headingLevel: 3 | 4;
  teamName: string;
  isEnteredName: boolean;
  teamNameId: string;
  memberCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export function CollapsibleStats({
  headingLevel,
  teamName,
  isEnteredName,
  teamNameId,
  memberCount,
  open,
  onOpenChange,
  children,
}: CollapsibleStatsProps) {
  const t = useTranslations("game.stats");
  const TeamHeading = headingLevel === 3 ? TypographyH3 : TypographyH4;

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <TeamHeading className="text-base">
        <CollapsibleTrigger
          className={cn(
            "group flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left",
            "bg-card shadow-card hover:bg-muted/50 transition-colors",
            "min-h-11 cursor-pointer",
          )}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span
              id={teamNameId}
              translate={isEnteredName ? "no" : undefined}
              className="min-w-0 wrap-break-word"
            >
              {teamName}
            </span>
            <TypographyMuted as="span" className="shrink-0 font-sans font-normal tracking-normal">
              {t("memberCount", { count: memberCount })}
            </TypographyMuted>
          </span>
          <ChevronDown
            className={cn(
              "size-5 shrink-0 text-muted-foreground",
              "transition-transform duration-200 motion-reduce:transition-none",
              "group-data-[panel-open]:rotate-180",
            )}
          />
        </CollapsibleTrigger>
      </TeamHeading>
      <CollapsibleContent className="pt-2">{children}</CollapsibleContent>
    </Collapsible>
  );
}
