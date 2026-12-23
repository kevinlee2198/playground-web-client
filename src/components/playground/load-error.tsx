"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useTransition } from "react";

function focusHeading(id: string): void {
  const heading = document.getElementById(id);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus();
}

interface LoadErrorProps {
  headingId: string;
  onRetry: () => void;
}

export function LoadError({ headingId, onRetry }: LoadErrorProps) {
  const t = useTranslations("common");
  const [isRetrying, startRetry] = useTransition();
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
