import type { Client, FormattedExecutionResult } from "graphql-ws";
import { ErrorClassification } from "@/lib/graphql-error-classification";
import { MAX_RETRIES, retryWait, STABLE_AFTER_MS } from "./live-timing";
import { subscribe } from "./subscribe";
import { operationNameOf, type TypedDocument } from "./typed-document";
import { isConnected } from "./ws-client";

type StopReason = "signIn" | "other";

export type LiveState =
  | { status: "connecting" | "live" | "retrying" }
  | { status: "stopped"; reason: StopReason };

interface LiveSink<TResult> {
  next: (result: FormattedExecutionResult<TResult>) => void;
  onState: (state: LiveState) => void;
}

function stopReasonOf(error: unknown): StopReason | null {
  if (!Array.isArray(error)) return null;
  const classifications = error.map((each) => each?.extensions?.classification);
  if (classifications.includes(ErrorClassification.UNAUTHORIZED)) return "signIn";
  return classifications.includes(ErrorClassification.FORBIDDEN) ||
    classifications.includes(ErrorClassification.BAD_REQUEST)
    ? "other"
    : null;
}

export function subscribeLive<TResult, TVariables extends Record<string, unknown>>(
  client: Client,
  document: TypedDocument<TResult, TVariables>,
  variables: TVariables,
  { next, onState }: LiveSink<TResult>,
): () => void {
  let status: LiveState["status"] | null = null;
  let hasEnded = false;
  let awaitsFirstMessage = false;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stableTimer: ReturnType<typeof setTimeout> | undefined;
  let release = () => {};

  function report(state: LiveState) {
    if (state.status === status) return;
    status = state.status;
    clearTimeout(stableTimer);
    if (status === "live") {
      stableTimer = setTimeout(() => {
        retries = 0;
      }, STABLE_AFTER_MS);
    }
    onState(state);
  }

  function end() {
    hasEnded = true;
    clearTimeout(retryTimer);
    clearTimeout(stableTimer);
    for (const stopListening of listening) stopListening();
    release();
  }

  function stop(reason: StopReason) {
    end();
    report({ status: "stopped", reason });
  }

  function start() {
    release = subscribe(client, document, variables, {
      next: (result) => {
        if (awaitsFirstMessage) {
          awaitsFirstMessage = false;
          report({ status: "live" });
        }
        next(result);
      },
      error: (error) => {
        if (hasEnded) return;
        console.error(`The subscription ${operationNameOf(document)} ended:`, error);
        const reason = stopReasonOf(error) ?? (retries === MAX_RETRIES ? "other" : null);
        if (reason) return stop(reason);
        release();
        awaitsFirstMessage = true;
        report({ status: "retrying" });
        retryTimer = setTimeout(start, retryWait(retries));
        retries += 1;
      },
      complete: () => {
        if (!hasEnded) stop("other");
      },
    });
  }

  const listening = [
    client.on("connected", () => {
      if (!awaitsFirstMessage) report({ status: "live" });
    }),
    client.on("closed", () => report({ status: "retrying" })),
  ];
  report({ status: isConnected(client) ? "live" : "connecting" });
  start();

  return end;
}
