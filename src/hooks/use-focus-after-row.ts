import { focusHeading } from "@/lib/focus-heading";
import { useLayoutEffect, useRef, type RefObject } from "react";

function focusedControl(): Element | null {
  const focused = document.activeElement;
  const menuButtonId = focused?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  return menuButtonId ? document.getElementById(menuButtonId) : focused;
}

export function useFocusAfterRow(headingId: string): RefObject<HTMLLIElement | null> {
  const rowRef = useRef<HTMLLIElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    return () => {
      const focused = focusedControl();
      if (!row?.parentElement || !row.contains(focused)) return;

      const position = Array.from<Element | null>(row.querySelectorAll("button")).indexOf(focused);
      const rows = Array.from(row.parentElement.children);
      const index = rows.indexOf(row);
      const nearestFirst = [...rows.slice(index + 1), ...rows.slice(0, index).toReversed()];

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
