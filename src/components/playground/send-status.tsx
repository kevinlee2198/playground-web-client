"use client";

import { NOTICED_AFTER_MS, useLastsLonger } from "@/hooks/use-lasts-longer";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let sendsRunning = 0;
let updatesShown = 0;

function tellAll() {
  listeners.forEach((listener) => listener());
}

function countSends(change: 1 | -1) {
  sendsRunning += change;
  tellAll();
}

function countUpdates(change: 1 | -1) {
  updatesShown += change;
  tellAll();
}

export async function announceWhile<T>(sending: Promise<T>): Promise<T> {
  countSends(1);
  try {
    return await sending;
  } finally {
    countSends(-1);
  }
}

export function announceUpdate(): () => void {
  countUpdates(1);
  return () => countUpdates(-1);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function SendStatus() {
  const t = useTranslations("common");
  const isSending = useSyncExternalStore(
    subscribe,
    () => sendsRunning > 0,
    () => false,
  );
  const isUpdated = useSyncExternalStore(
    subscribe,
    () => updatesShown > 0,
    () => false,
  );
  const isSlow = useLastsLonger(isSending, NOTICED_AFTER_MS);

  return (
    <div aria-live="polite" className="sr-only">
      {isSlow ? t("pending.sending") : null}
      {isUpdated ? <p>{t("success.contentUpdated")}</p> : null}
    </div>
  );
}
