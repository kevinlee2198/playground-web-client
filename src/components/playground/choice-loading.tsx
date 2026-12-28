"use client";

import { LoadingStatus } from "@/components/ui/loading-status";
import { useLastsLonger } from "@/hooks/use-lasts-longer";
import { useLatestParams } from "@/hooks/use-latest-params";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

const SHOW_LOADING_AFTER_MS = 300;

function useChoiceIsSlow() {
  const { isOpening } = useLatestParams();
  return useLastsLonger(isOpening, SHOW_LOADING_AFTER_MS);
}

export function ChoiceLoading() {
  const t = useTranslations("common.pending");

  return (
    <div className="size-4 shrink-0">
      <LoadingStatus loading={useChoiceIsSlow()} label={t("loading")} />
    </div>
  );
}

interface ChosenContentProps {
  children: ReactNode;
  className?: string;
}

export function ChosenContent({ children, className }: ChosenContentProps) {
  return (
    <div
      aria-busy={useChoiceIsSlow()}
      className={cn("transition-opacity aria-busy:opacity-50", className)}
    >
      {children}
    </div>
  );
}
