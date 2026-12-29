"use client";

import { RollingNumber } from "@/components/game/rolling-number";
import { useState } from "react";

interface RollingScoreProps {
  value: number;
  className?: string;
}

export function RollingScore({ value, className }: RollingScoreProps) {
  const [counted, setCounted] = useState({ value, rollKey: 0 });
  if (!Object.is(counted.value, value)) {
    setCounted({ value, rollKey: counted.rollKey + 1 });
  }

  return (
    <RollingNumber
      value={value}
      text={String(value)}
      rollKey={counted.rollKey}
      className={className}
    />
  );
}
