import { focusHeading } from "@/lib/focus-heading";
import { focusedControl } from "@/lib/focused-control";
import { othersNearestFirst } from "@/lib/others-nearest-first";
import { useLayoutEffect, useRef, type RefObject } from "react";

export function useFocusAfterRow(headingId: string): RefObject<HTMLLIElement | null> {
  const rowRef = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    return () => {
      const focused = focusedControl();
      if (!row?.parentElement || !row.contains(focused)) return;

      const position = Array.from<Element | null>(row.querySelectorAll("button")).indexOf(focused);
      const nearestFirst = othersNearestFirst(Array.from(row.parentElement.children), row);

      queueMicrotask(() => {
        if (row.isConnected) return;

        const buttons = nearestFirst
          .filter(({ isConnected }) => isConnected)
          .map((other) => other.querySelectorAll("button"))
          .find(({ length }) => length > 0);
        if (buttons) (buttons[position] ?? buttons[0]).focus();
        else focusHeading(headingId);
      });
    };
  }, [headingId]);

  return rowRef;
}
