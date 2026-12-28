"use client";

import { useEffect, useEffectEvent } from "react";

const listeners = new Set<() => void>();

export function tellCurrentTabPressed() {
  listeners.forEach((listener) => listener());
}

export function useCurrentTabPress(onPress: () => void) {
  const pressed = useEffectEvent(onPress);

  useEffect(() => {
    const listener = () => pressed();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}
