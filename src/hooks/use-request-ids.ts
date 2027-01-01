import { useState } from "react";

export function useRequestIds<T>() {
  const [requestIds] = useState(() => new Map<string, string>());

  return {
    requestIdFor(thing: T): string {
      const key = JSON.stringify(thing);
      const requestId = requestIds.get(key) ?? crypto.randomUUID();
      requestIds.set(key, requestId);
      return requestId;
    },
    hasRequestId(thing: T): boolean {
      return requestIds.has(JSON.stringify(thing));
    },
    forget(thing: T): void {
      requestIds.delete(JSON.stringify(thing));
    },
  };
}
