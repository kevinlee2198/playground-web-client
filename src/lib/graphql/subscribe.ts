import type { Client, FormattedExecutionResult, Sink } from "graphql-ws";
import { operationNameOf, type TypedDocument } from "./typed-document";

export function subscribe<TResult, TVariables extends Record<string, unknown>>(
  client: Client,
  document: TypedDocument<TResult, TVariables>,
  variables: TVariables,
  sink: Sink<FormattedExecutionResult<TResult>>,
): () => void {
  return client.subscribe<TResult>(
    { operationName: operationNameOf(document), query: document, variables },
    sink,
  );
}
