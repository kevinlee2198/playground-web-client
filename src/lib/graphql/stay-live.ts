import type { Client } from "graphql-ws";
import { subscribeLive } from "./subscribe-live";
import type { TypedDocument } from "./typed-document";

const RESTART_AFTER_MS = 60_000;

interface StayLiveSink<TResult> {
  next: (data: TResult) => void;
  onStart?: () => void;
}

export function stayLive<TResult>(
  client: Client,
  document: TypedDocument<TResult, Record<string, never>>,
  { next, onStart }: StayLiveSink<TResult>,
): () => void {
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe: () => void;

  function subscribe() {
    unsubscribe = subscribeLive(
      client,
      document,
      {},
      {
        next: ({ data }) => {
          if (data) next(data);
        },
        onState: (state) => {
          if (state.status === "live") onStart?.();
          if (state.status === "stopped" && state.reason !== "signIn") {
            restartTimer = setTimeout(subscribe, RESTART_AFTER_MS);
          }
        },
      },
    );
  }

  subscribe();
  return () => {
    clearTimeout(restartTimer);
    unsubscribe();
  };
}
