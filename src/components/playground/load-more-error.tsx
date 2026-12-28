"use client";

import { LoadError } from "@/components/playground/load-error";
import { isFocusLost } from "@/lib/focused-control";
import { useLayoutEffect, useRef, type ComponentProps } from "react";

export function LoadMoreError(props: ComponentProps<typeof LoadError>) {
  const ref = useRef<HTMLDivElement>(null);
  const takesFocus = useRef(false);

  useLayoutEffect(() => {
    if (isFocusLost()) takesFocus.current = true;
    if (takesFocus.current) ref.current?.querySelector("button")?.focus();
  }, []);

  return (
    <div ref={ref}>
      <LoadError {...props} />
    </div>
  );
}
