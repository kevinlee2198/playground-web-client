import { useCallback, useSyncExternalStore } from "react";
import type { ActiveCell } from "./grid-navigation";

export interface ActiveCellStore {
  get: () => ActiveCell;
  set: (cell: ActiveCell) => void;
  isActive: (cell: ActiveCell) => boolean;
  subscribe: (cell: ActiveCell, listener: () => void) => () => void;
  subscribeMoves: (listener: () => void) => () => void;
}

function keyOf({ rowKey, targetId }: ActiveCell): string {
  return `${rowKey} ${targetId}`;
}

export function createActiveCellStore(initial: ActiveCell): ActiveCellStore {
  let active = initial;
  const listeners = new Map<string, Set<() => void>>();
  const moveListeners = new Set<() => void>();

  return {
    get: () => active,
    isActive: (cell) => keyOf(cell) === keyOf(active),
    set: (cell) => {
      const previous = keyOf(active);
      const next = keyOf(cell);
      if (previous === next) return;
      active = cell;
      for (const key of [previous, next]) listeners.get(key)?.forEach((listener) => listener());
      moveListeners.forEach((listener) => listener());
    },
    subscribe: (cell, listener) => {
      const key = keyOf(cell);
      const others = listeners.get(key) ?? new Set();
      listeners.set(key, others.add(listener));
      return () => {
        others.delete(listener);
        if (others.size === 0 && listeners.get(key) === others) listeners.delete(key);
      };
    },
    subscribeMoves: (listener) => {
      moveListeners.add(listener);
      return () => moveListeners.delete(listener);
    },
  };
}

export function useActiveCell({ subscribeMoves, get }: ActiveCellStore): ActiveCell {
  return useSyncExternalStore(subscribeMoves, get, get);
}

export function useTabIndex(store: ActiveCellStore, rowKey: string, targetId: string): 0 | -1 {
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe({ rowKey, targetId }, listener),
    [store, rowKey, targetId],
  );
  const isActive = () => store.isActive({ rowKey, targetId });
  return useSyncExternalStore(subscribe, isActive, isActive) ? 0 : -1;
}
