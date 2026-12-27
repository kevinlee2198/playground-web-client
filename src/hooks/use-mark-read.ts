import type { Outcome } from "@/lib/graphql/change";
import { useRef } from "react";
import { outcomeOf } from "./use-change";

export function useMarkRead(mark: (upTo: string) => Promise<Outcome<unknown, unknown>>) {
  const isSendingRef = useRef(false);
  const waitingRef = useRef<string | null>(null);

  return async function markRead(upTo: string) {
    waitingRef.current = upTo;
    if (isSendingRef.current) return;

    isSendingRef.current = true;
    while (waitingRef.current !== null) {
      const next = waitingRef.current;
      waitingRef.current = null;
      await outcomeOf(() => mark(next));
    }
    isSendingRef.current = false;
  };
}
