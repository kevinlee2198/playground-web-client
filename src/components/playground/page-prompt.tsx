"use client";

import { Button } from "@/components/ui/button";
import { TypographyH1 } from "@/components/ui/typography";
import { focusHeading } from "@/lib/focus-heading";
import { useId, useLayoutEffect, useState } from "react";

function focusedElement() {
  return typeof document === "undefined" ? null : document.activeElement;
}

interface PagePromptProps {
  slot: string;
  title: string;
  action: string;
  onAction: () => void;
  alwaysTakesFocus?: boolean;
}

export function PagePrompt({
  slot,
  title,
  action,
  onAction,
  alwaysTakesFocus = false,
}: PagePromptProps) {
  const headingId = useId();
  const [focusedBefore] = useState(focusedElement);

  useLayoutEffect(() => {
    const hasLostFocus = focusedBefore !== null && !focusedBefore.checkVisibility();
    if (alwaysTakesFocus || hasLostFocus) focusHeading(headingId);
  }, [alwaysTakesFocus, focusedBefore, headingId]);

  return (
    <section
      data-slot={slot}
      aria-labelledby={headingId}
      className="flex min-h-[50vh] flex-col items-center justify-center px-4"
    >
      <TypographyH1 id={headingId} className="mb-6 text-3xl">
        {title}
      </TypographyH1>
      <Button onClick={onAction}>{action}</Button>
    </section>
  );
}
