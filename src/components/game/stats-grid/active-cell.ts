import { useCallback, useSyncExternalStore } from "react";
import type { ActiveCell } from "./grid-navigation";

export interface ActiveCellStore {
  get: () => ActiveCell;
  set: (cell: ActiveCell) => void;
  isActive: (cell: ActiveCell) => boolean;
  subscribe: (cell: ActiveCell, listener: () => void) => () => void;
}

function keyOf({ rowKey, targetId }: ActiveCell): string {
  return `${rowKey} ${targetId}`;
}

export function createActiveCellStore(initial: ActiveCell): ActiveCellStore {
  let active = initial;
  const listeners = new Map<string, () => void>();

  return {
    get: () => active,
    isActive: (cell) => keyOf(cell) === keyOf(active),
    set: (cell) => {
      const previous = keyOf(active);
      const next = keyOf(cell);
      if (previous === next) return;
      active = cell;
      listeners.get(previous)?.();
      listeners.get(next)?.();
    },
    subscribe: (cell, listener) => {
      const key = keyOf(cell);
      listeners.set(key, listener);
      return () => {
        if (listeners.get(key) === listener) listeners.delete(key);
      };
    },
  };
}

export function useTabIndex(store: ActiveCellStore, rowKey: string, targetId: string): 0 | -1 {
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe({ rowKey, targetId }, listener),
    [store, rowKey, targetId],
  );
  const isActive = () => store.isActive({ rowKey, targetId });
  return useSyncExternalStore(subscribe, isActive, isActive) ? 0 : -1;
}
