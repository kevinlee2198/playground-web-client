interface Listeners {
  subscribe: (key: string, listener: () => void) => () => void;
  tell: (key: string) => void;
}

export function createListeners(): Listeners {
  const listeners = new Map<string, Set<() => void>>();
  return {
    subscribe(key, listener) {
      const others = listeners.get(key) ?? new Set();
      listeners.set(key, others.add(listener));
      return () => {
        others.delete(listener);
        if (others.size === 0 && listeners.get(key) === others) listeners.delete(key);
      };
    },
    tell(key) {
      listeners.get(key)?.forEach((listener) => listener());
    },
  };
}
