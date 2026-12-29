"use client";

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { rollPlan, type RollCell } from "@/features/game/rolling";
import { cn } from "@/lib/utils";
import { useLayoutEffect, useRef, useState } from "react";

const TIMING: KeyframeAnimationOptions = {
  duration: 400,
  easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  fill: "both",
};

const MAX_ROLLS_PER_FRAME = 60;

const FADE_IN: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

const MOTIONS: Record<string, Keyframe[]> = {
  "in-up": [
    { transform: "translateY(100%)", opacity: 0 },
    { transform: "translateY(0)", opacity: 1 },
  ],
  "in-down": [
    { transform: "translateY(-100%)", opacity: 0 },
    { transform: "translateY(0)", opacity: 1 },
  ],
  "out-up": [
    { transform: "translateY(0)", opacity: 1 },
    { transform: "translateY(-100%)", opacity: 0 },
  ],
  "out-down": [
    { transform: "translateY(0)", opacity: 1 },
    { transform: "translateY(100%)", opacity: 0 },
  ],
};

let rollsStartedThisFrame = 0;

function claimRollSlot(): boolean {
  if (rollsStartedThisFrame === 0) {
    requestAnimationFrame(() => {
      rollsStartedThisFrame = 0;
    });
  }
  rollsStartedThisFrame += 1;
  return rollsStartedThisFrame <= MAX_ROLLS_PER_FRAME;
}

type Value = number | boolean | null;

type Roll = { kind: "fade" } | { kind: "digits"; cells: RollCell[] };

interface Shown {
  value: Value;
  text: string;
  rollKey: number;
  roll: Roll | null;
}

function nextRoll(shown: Shown, value: Value, text: string): Roll | null {
  if (value === null) return null;
  if (typeof value === "boolean" || shown.value === null) return { kind: "fade" };
  const cells = rollPlan(shown.text, text);
  return cells ? { kind: "digits", cells } : null;
}

function RollingCell({ cell }: { cell: RollCell }) {
  const rollIn = `in-${cell.direction}`;
  const rollOut = `out-${cell.direction}`;
  if (cell.from === cell.to) return <span>{cell.to}</span>;
  if (cell.from === "") return <span data-roll={rollIn}>{cell.to}</span>;
  if (cell.to === "") return <span data-roll={rollOut}>{cell.from}</span>;
  return (
    <span className="relative">
      <span data-roll={rollIn} className="inline-block">
        {cell.to}
      </span>
      <span data-roll={rollOut} className="absolute top-0 right-0">
        {cell.from}
      </span>
    </span>
  );
}

interface RollingNumberProps {
  value: Value;
  text: string;
  rollKey: number;
  className?: string;
}

export function RollingNumber({ value, text, rollKey, className }: RollingNumberProps) {
  const reducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<Shown>({ value, text, rollKey, roll: null });

  if (shown.text !== text) {
    const rolls = shown.rollKey !== rollKey && !reducedMotion;
    setShown({ value, text, rollKey, roll: rolls ? nextRoll(shown, value, text) : null });
  } else if (!Object.is(shown.value, value) || shown.rollKey !== rollKey || (reducedMotion && shown.roll)) {
    setShown({ value, text, rollKey, roll: reducedMotion ? null : shown.roll });
  }

  const { roll } = shown;

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!roll || !root) return;

    const animations =
      roll.kind === "fade"
        ? [root.animate(FADE_IN, TIMING)]
        : Object.entries(MOTIONS).flatMap(([motion, keyframes]) =>
            Array.from(root.querySelectorAll(`[data-roll="${motion}"]`), (element) =>
              element.animate(keyframes, TIMING),
            ),
          );
    if (!claimRollSlot()) {
      for (const animation of animations) animation.finish();
    }

    const settle = () =>
      setShown((current) => (current.roll === roll ? { ...current, roll: null } : current));
    Promise.all(animations.map((animation) => animation.finished)).then(settle, settle);
    return () => {
      for (const animation of animations) animation.cancel();
    };
  }, [roll]);

  const rolling = roll?.kind === "digits";

  return (
    <span
      ref={rootRef}
      className={cn(
        "inline-block",
        className,
        rolling && "relative [-webkit-text-fill-color:transparent]",
      )}
    >
      {text}
      {rolling ? (
        <span
          aria-hidden="true"
          className="absolute top-0 inline-flex -translate-x-full overflow-y-clip whitespace-nowrap select-none [-webkit-text-fill-color:currentcolor]"
        >
          {roll.cells.map((cell, index) => (
            <RollingCell key={index} cell={cell} />
          ))}
        </span>
      ) : null}
    </span>
  );
}
