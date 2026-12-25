"use client";

import { LoadError } from "@/components/playground/load-error";
import { useLayoutEffect, useRef, type ComponentProps } from "react";

export function LoadMoreError(props: ComponentProps<typeof LoadError>) {
  const ref = useRef<HTMLDivElement>(null);
  const takesFocus = useRef(false);

  useLayoutEffect(() => {
    if (document.activeElement === document.body) takesFocus.current = true;
    if (takesFocus.current) ref.current?.querySelector("button")?.focus();
  }, []);

  return (
    <div ref={ref}>
      <LoadError {...props} />
    </div>
  );
}
