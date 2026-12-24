"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted } from "@/components/ui/typography";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useTransition } from "react";

interface LoadErrorProps {
  headingId: string;
  onRetry: () => void;
  isLoading?: boolean;
}

export function LoadError({ headingId, onRetry, isLoading = false }: LoadErrorProps) {
  const t = useTranslations("common");
  const [isRetryPending, startRetry] = useTransition();
  const isRetrying = isRetryPending || isLoading;
  const retryRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const retryButton = retryRef.current;
    return () => {
      if (document.activeElement === retryButton) focusHeading(headingId);
    };
  }, [headingId]);

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <div role="alert" className="min-h-5">
        {isRetrying ? null : <TypographyMuted>{t("errors.loadError")}</TypographyMuted>}
      </div>
      <Button
        ref={retryRef}
        variant="outline"
        size="sm"
        onClick={() => startRetry(onRetry)}
        disabled={isRetrying}
        focusableWhenDisabled
        aria-busy={isRetrying}
      >
        {isRetrying ? <Spinner data-icon="inline-start" /> : null}
        {t("actions.retry")}
      </Button>
    </div>
  );
}
