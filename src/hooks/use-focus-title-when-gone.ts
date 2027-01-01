import { isArrivalExpected } from "@/components/playground/arrival";
import { focusPageTitleIfLost } from "@/lib/focus-heading";
import { useLayoutEffect, useRef, type RefObject } from "react";

export function useFocusTitleWhenGone(): RefObject<HTMLDivElement | null> {
  const partRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const part = partRef.current;
    return () => {
      queueMicrotask(() => {
        if (!part?.isConnected && !isArrivalExpected()) focusPageTitleIfLost();
      });
    };
  }, []);

  return partRef;
}
