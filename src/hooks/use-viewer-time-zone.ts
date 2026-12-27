import { useSyncExternalStore } from "react";

export function deviceTimeZone() {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return timeZone && timeZone !== "Etc/Unknown" ? timeZone : "UTC";
}

export function useViewerTimeZone() {
  return useSyncExternalStore(() => () => {}, deviceTimeZone, () => null);
}
