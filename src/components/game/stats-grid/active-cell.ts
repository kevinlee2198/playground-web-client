import { useCallback, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { ActiveCell } from "./grid-navigation";

export interface ActiveCellStore {
  get: () => ActiveCell;
  set: (cell: ActiveCell) => void;
  isActive: (cell: ActiveCell) => boolean;
  subscribe: (cell: ActiveCell, listener: () => void) => () => void;
  subscribeMoves: (listener: () => void) => () => void;
  edit: (cell: ActiveCell, text: string | null) => void;
  stopEditing: (cell: ActiveCell) => void;
  editing: (cell: ActiveCell) => { text: string | null } | null;
  openCell: () => ActiveCell | null;
}

function keyOf({ rowKey, targetId }: ActiveCell): string {
  return `${rowKey} ${targetId}`;
}

export function createActiveCellStore(initial: ActiveCell): ActiveCellStore {
  let active = initial;
  const listeners = new Map<string, Set<() => void>>();
  const moveListeners = new Set<() => void>();
  const open = new Map<string, { cell: ActiveCell; text: string | null }>();

  function tell(key: string) {
    listeners.get(key)?.forEach((listener) => listener());
  }

  return {
    get: () => active,
    isActive: (cell) => keyOf(cell) === keyOf(active),
    set: (cell) => {
      const previous = keyOf(active);
      const next = keyOf(cell);
      if (previous === next) return;
      active = cell;
      tell(previous);
      tell(next);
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
    edit: (cell, text) => {
      const key = keyOf(cell);
      open.set(key, { cell, text });
      flushSync(() => tell(key));
    },
    stopEditing: (cell) => {
      const key = keyOf(cell);
      open.delete(key);
      tell(key);
    },
    editing: (cell) => open.get(keyOf(cell)) ?? null,
    openCell: () => [...open.values()].at(-1)?.cell ?? null,
  };
}

export function useActiveCell({ subscribeMoves, get }: ActiveCellStore): ActiveCell {
  return useSyncExternalStore(subscribeMoves, get, get);
}

function useCell<T>(
  store: ActiveCellStore,
  rowKey: string,
  targetId: string,
  read: (cell: ActiveCell) => T,
): T {
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe({ rowKey, targetId }, listener),
    [store, rowKey, targetId],
  );
  const get = () => read({ rowKey, targetId });
  return useSyncExternalStore(subscribe, get, get);
}

export function useTabIndex(store: ActiveCellStore, rowKey: string, targetId: string): 0 | -1 {
  return useCell(store, rowKey, targetId, store.isActive) ? 0 : -1;
}

export function useEditing(
  store: ActiveCellStore,
  rowKey: string,
  targetId: string,
): { text: string | null } | null {
  return useCell(store, rowKey, targetId, store.editing);
}
