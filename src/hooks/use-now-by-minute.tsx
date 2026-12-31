"use client";

import { useNow } from "next-intl";
import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

const ONE_MINUTE_MS = 60_000;

const ServerNowContext = createContext<Date | null>(null);

export function ServerNowProvider({ now, children }: { now: Date; children: ReactNode }) {
  return <ServerNowContext value={now}>{children}</ServerNowContext>;
}

export function useNowByMinute(): Date {
  const now = useNow({ updateInterval: ONE_MINUTE_MS });
  const serverNow = useContext(ServerNowContext);
  const drawnAt = useSyncExternalStore(
    () => () => {},
    () => null,
    () => serverNow,
  );
  return drawnAt ?? now;
}
