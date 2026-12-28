"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let sendsRunning = 0;

function countSends(change: 1 | -1) {
  sendsRunning += change;
  listeners.forEach((listener) => listener());
}

export async function announceWhile<T>(send: () => Promise<T>): Promise<T> {
  countSends(1);
  try {
    return await send();
  } finally {
    countSends(-1);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function SendStatus() {
  const t = useTranslations("common.pending");
  const isSending = useSyncExternalStore(
    subscribe,
    () => sendsRunning > 0,
    () => false,
  );

  return (
    <div aria-live="polite" className="sr-only">
      {isSending ? t("sending") : null}
    </div>
  );
}
