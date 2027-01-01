"use client";

import { RollingScore } from "@/features/game/score/rolling-score";
import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";

const ANIMATION_DURATION = 600;

function useScoreAnimation(
  value: number,
  blockRef: React.RefObject<HTMLDivElement | null>,
): void {
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const block = blockRef.current;
    if (!block) return;

    block.classList.remove("animate-score-bg-pulse");

    // Force a reflow so the browser registers the removal before re-adding
    void block.offsetWidth;

    block.classList.add("animate-score-bg-pulse");

    const timer = window.setTimeout(() => {
      block.classList.remove("animate-score-bg-pulse");
    }, ANIMATION_DURATION);

    return () => window.clearTimeout(timer);
  }, [value, blockRef]);
}

interface AnimatedScoreProps {
  value: number;
  winning: boolean;
  scoreClass: string;
}

export function AnimatedScore({ value, winning, scoreClass }: AnimatedScoreProps) {
  const blockRef = useRef<HTMLDivElement>(null);

  useScoreAnimation(value, blockRef);

  return (
    <div ref={blockRef} className="rounded-lg px-2 py-1 max-[359px]:px-0">
      <p
        className={cn(
          "font-bold font-heading",
          scoreClass,
          winning ? "text-primary" : undefined,
        )}
      >
        <RollingScore
          value={value}
          className="inline-block min-w-[2ch] text-center tabular-nums"
        />
      </p>
    </div>
  );
}
