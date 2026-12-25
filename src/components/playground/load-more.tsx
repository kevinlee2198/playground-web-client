"use client";

import { LoadMoreError } from "@/components/playground/load-more-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { focusHeading } from "@/lib/focus-heading";
import { cn } from "@/lib/utils";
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
  const hadFocus = useRef(false);
  const focusShownHeading = useEffectEvent(() => focusHeading(headingId));

  useLayoutEffect(() => {
    const element = ref.current;
    if (hadFocus.current) element?.querySelector("button")?.focus();
    return () => {
      hadFocus.current = element?.contains(document.activeElement) ?? false;
      if (hadFocus.current) focusShownHeading();
    };
  }, []);

  return (
    <div ref={ref} className={cn("flex justify-center", className)}>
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
