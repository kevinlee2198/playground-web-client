"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ScrollDirection = "up" | "down" | "idle";

interface UseScrollDirectionOptions {
  threshold?: number;
}

export function useScrollDirection(
  options: UseScrollDirectionOptions = {},
): ScrollDirection {
  const { threshold = 10 } = options;

  const [direction, setDirection] = useState<ScrollDirection>("idle");

  const lastScrollY = useRef(0);
  const rafId = useRef<number | null>(null);

  const handleScroll = useCallback(() => {
    if (rafId.current !== null) return;

    rafId.current = requestAnimationFrame(() => {
      const currentY = Math.max(0, window.scrollY);
      const diff = currentY - lastScrollY.current;

      if (Math.abs(diff) >= threshold) {
        lastScrollY.current = currentY;
        setDirection(diff > 0 ? "down" : "up");
      }

      rafId.current = null;
    });
  }, [threshold]);

  useEffect(() => {
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId.current !== null) {
        cancelAnimationFrame(rafId.current);
      }
    };
  }, [handleScroll]);

  return direction;
}
