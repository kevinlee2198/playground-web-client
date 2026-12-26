"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TypographyMuted } from "@/components/ui/typography";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useEffectEvent, useLayoutEffect, useRef } from "react";

interface LoadErrorProps {
  headingId: string;
  onRetry: () => void;
  isLoading: boolean;
  failure: "signIn" | "failed";
}

export function LoadError({ headingId, onRetry, isLoading, failure }: LoadErrorProps) {
  const t = useTranslations("common");
  const retryRef = useRef<HTMLButtonElement>(null);
  const focusShownHeading = useEffectEvent(() => focusHeading(headingId));

  useLayoutEffect(() => {
    const retryButton = retryRef.current;
    return () => {
      if (document.activeElement === retryButton) focusShownHeading();
    };
  }, []);

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <div role="alert" className="min-h-5">
        {isLoading ? null : (
          <TypographyMuted>
            {t(failure === "signIn" ? "outcomes.signIn" : "errors.loadError")}
          </TypographyMuted>
        )}
      </div>
      <Button
        ref={retryRef}
        variant="outline"
        size="sm"
        onClick={onRetry}
        disabled={isLoading}
        focusableWhenDisabled
        aria-busy={isLoading}
      >
        {isLoading ? <Spinner data-icon="inline-start" /> : null}
        {t("actions.retry")}
      </Button>
    </div>
  );
}
