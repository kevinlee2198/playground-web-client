import type { Client, FormattedExecutionResult } from "graphql-ws";
import { parseClassification } from "./error-classification";
import { FIRST_EVENT_LIMIT_MS, MAX_RETRIES, retryWait, STABLE_AFTER_MS } from "./live-timing";
import { subscribe } from "./subscribe";
import { operationNameOf, type TypedDocument } from "./typed-document";
import { isConnected, needsSignIn } from "./ws-client";

type StopReason = "signIn" | "refused" | "other";

export type LiveState =
  | { status: "connecting" | "live" | "retrying" }
  | { status: "stopped"; reason: StopReason };

interface LiveSink<TResult> {
  next: (result: FormattedExecutionResult<TResult>) => void;
  onState: (state: LiveState) => void;
}

function stopReasonOf(error: unknown): StopReason | null {
  if (!Array.isArray(error)) return null;
  const classifications = error.map((each) => parseClassification(each?.extensions?.classification));
  if (classifications.includes("UNAUTHORIZED")) return "signIn";
  if (classifications.includes("FORBIDDEN")) return "refused";
  return classifications.includes("BAD_REQUEST") ? "other" : null;
}

export function subscribeLive<TResult, TVariables extends Record<string, unknown>>(
  client: Client,
  document: TypedDocument<TResult, TVariables>,
  variables: TVariables,
  { next, onState }: LiveSink<TResult>,
): () => void {
  let status: LiveState["status"] | null = null;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let stableTimer: ReturnType<typeof setTimeout> | undefined;
  let firstEventTimer: ReturnType<typeof setTimeout> | undefined;
  let release: (() => void) | null = null;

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

  function leave() {
    clearTimeout(firstEventTimer);
    release?.();
    release = null;
  }

  function end() {
    clearTimeout(retryTimer);
    clearTimeout(stableTimer);
    for (const stopListening of listening) stopListening();
    leave();
  }

  function stop(reason: StopReason) {
    end();
    report({ status: "stopped", reason });
  }

  function lose() {
    if (retries === MAX_RETRIES) return stop("other");
    leave();
    report({ status: "retrying" });
    retryTimer = setTimeout(start, retryWait(retries));
    retries += 1;
  }

  function awaitFirstEvent() {
    clearTimeout(firstEventTimer);
    firstEventTimer = setTimeout(lose, FIRST_EVENT_LIMIT_MS);
  }

  function logErrors(errors: unknown) {
    console.error(`The subscription ${operationNameOf(document)} ended:`, errors);
  }

  function start() {
    let isOver = false;
    const unsubscribe = subscribe(client, document, variables, {
      next: (result) => {
        if (isOver) return;
        if (result.errors?.length) {
          logErrors(result.errors);
          return lose();
        }
        clearTimeout(firstEventTimer);
        report({ status: "live" });
        next(result);
      },
      error: (error) => {
        if (isOver) return;
        logErrors(error);
        const reason = stopReasonOf(error);
        if (reason) stop(reason);
        else lose();
      },
      complete: () => {
        if (!isOver) stop("other");
      },
    });
    release = () => {
      isOver = true;
      unsubscribe();
    };
    if (isConnected(client)) awaitFirstEvent();
  }

  const listening = [
    client.on("connected", () => {
      if (needsSignIn(client)) stop("signIn");
      else if (release) awaitFirstEvent();
    }),
    client.on("closed", () => {
      clearTimeout(firstEventTimer);
      report({ status: "retrying" });
    }),
  ];
  report({ status: "connecting" });
  if (isConnected(client) && needsSignIn(client)) stop("signIn");
  else start();

  return end;
}
