"use client";

import { announceUpdate } from "@/components/playground/send-status";
import { LoadingStatus } from "@/components/ui/loading-status";
import { NOTICED_AFTER_MS, useLastsLonger } from "@/hooks/use-lasts-longer";
import { useLatestParams } from "@/hooks/use-latest-params";
import { cn } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect } from "react";

function useChoiceIsSlow() {
  const { isOpening } = useLatestParams();
  return useLastsLonger(isOpening, NOTICED_AFTER_MS);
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
  const { isOpening, hasOpened } = useLatestParams();
  const isUpdated = hasOpened && !isOpening;

  useEffect(() => {
    if (isUpdated) return announceUpdate();
  }, [isUpdated]);

  return (
    <div
      aria-busy={useChoiceIsSlow()}
      className={cn("transition-opacity aria-busy:opacity-50", className)}
    >
      {children}
    </div>
  );
}
