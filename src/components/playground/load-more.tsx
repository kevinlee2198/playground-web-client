"use client";

import { LoadMoreError } from "@/components/playground/load-more-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { focusHeading } from "@/lib/focus-heading";
import { useTranslations } from "next-intl";
import { useEffectEvent, useLayoutEffect, useRef, type ComponentProps } from "react";

interface LoadMoreProps extends Pick<ComponentProps<typeof Button>, "variant" | "size"> {
  headingId: string;
  onLoadMore: () => void;
  isLoading: boolean;
  failure: "signIn" | "failed" | null;
  className: string;
}

export function LoadMore({
  headingId,
  onLoadMore,
  isLoading,
  failure,
  className,
  variant = "outline",
  size,
}: LoadMoreProps) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDivElement>(null);
  const leftButton = useRef<HTMLButtonElement>(null);
  const focusShownHeading = useEffectEvent(() => focusHeading(headingId));

  useLayoutEffect(() => {
    const element = ref.current;
    leftButton.current?.focus();
    return () => {
      const button = element?.querySelector("button") ?? null;
      leftButton.current = document.activeElement === button ? button : null;
      if (leftButton.current) focusShownHeading();
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {failure === null ? (
        <Button
          variant={variant}
          size={size}
          onClick={onLoadMore}
          disabled={isLoading}
          focusableWhenDisabled
        >
          {isLoading && <Spinner data-icon="inline-start" />}
          {t("actions.loadMore")}
        </Button>
      ) : (
        <LoadMoreError
          headingId={headingId}
          onRetry={onLoadMore}
          isLoading={isLoading}
          failure={failure}
        />
      )}
    </div>
  );
}
