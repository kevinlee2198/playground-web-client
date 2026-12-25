import { act, waitFor } from "@testing-library/react";
import { vi } from "vitest";

type IntersectionCallback = (entries: { isIntersecting: boolean }[]) => void;

type IntersectionTriggers = {
  intersect: () => Promise<void>;
  intersectIfObserved: () => void;
};

export function stubEndOfListInView(): void {
  vi.stubGlobal(
    "IntersectionObserver",
    vi.fn(function (callback: IntersectionCallback) {
      let timer: ReturnType<typeof setTimeout>;
      return {
        observe() {
          timer = setTimeout(() => callback([{ isIntersecting: true }]));
        },
        disconnect() {
          clearTimeout(timer);
        },
      };
    }),
  );
}

export function stubIntersectionObserver(): IntersectionTriggers {
  let onIntersect: IntersectionCallback | null = null;

  vi.stubGlobal(
    "IntersectionObserver",
    vi.fn(function (callback: IntersectionCallback) {
      onIntersect = callback;
      return {
        observe() {
          callback([{ isIntersecting: false }]);
        },
        disconnect() {
          if (onIntersect === callback) onIntersect = null;
        },
      };
    }),
  );

  function intersectIfObserved(): void {
    act(() => onIntersect?.([{ isIntersecting: true }]));
  }

  async function intersect(): Promise<void> {
    await waitFor(() => {
      if (!onIntersect) throw new Error("Nothing is observing the end of the list");
    });
    intersectIfObserved();
  }

  return { intersect, intersectIfObserved };
}
