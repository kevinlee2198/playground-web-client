import { act } from "@testing-library/react";
import { vi } from "vitest";

type IntersectionCallback = (entries: { isIntersecting: boolean }[]) => void;

export function stubIntersectionObserver(): () => void {
  let onIntersect: IntersectionCallback | null = null;

  vi.stubGlobal(
    "IntersectionObserver",
    vi.fn(function (callback: IntersectionCallback) {
      onIntersect = callback;
      return { observe() {}, disconnect() {} };
    }),
  );

  return function intersect(): void {
    act(() => onIntersect?.([{ isIntersecting: true }]));
  };
}
