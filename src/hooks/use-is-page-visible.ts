import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function isPageVisible(): boolean {
  return document.visibilityState === "visible";
}

function getServerSnapshot(): boolean {
  return false;
}

export function useIsPageVisible(): boolean {
  return useSyncExternalStore(subscribe, isPageVisible, getServerSnapshot);
}
