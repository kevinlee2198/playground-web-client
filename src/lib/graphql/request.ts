import { env } from "@/lib/env";
import { GRAPHQL_PATH } from "@/lib/graphql-config";
import type { ErrorClassification } from "@/lib/graphql-error-classification";
import { getAuthHeaders } from "./auth-headers";
import { operationNameOf, type TypedDocument } from "./typed-document";

export interface GraphQLError {
  message: string;
  locations: { line: number; column: number }[];
  path: (string | number)[];
  extensions: { classification: ErrorClassification; [key: string]: unknown };
}

export interface GraphQLResult<TResult> {
  data: TResult | null;
  errors?: GraphQLError[];
}

interface RequestOptions {
  signal?: AbortSignal;
  cache?: "force-cache" | "no-store";
  next?: { revalidate?: false | 0 | number; tags?: string[] };
}

type RequestArgs<TVariables> =
  Record<string, never> extends TVariables
    ? [variables?: TVariables, options?: RequestOptions]
    : [variables: TVariables, options?: RequestOptions];

async function send<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  authHeaders: { Authorization?: string },
  [variables, options]: RequestArgs<TVariables>,
): Promise<GraphQLResult<TResult>> {
  const operationName = operationNameOf(document);
  const response = await fetch(env.API_SERVER_URL + GRAPHQL_PATH, {
    ...options,
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ query: document, operationName, variables }),
  });
  if (!response.ok) {
    throw new Error(
      `GraphQL request ${operationName} failed with status ${response.status} ${response.statusText}`,
    );
  }
  const result: GraphQLResult<TResult> = await response.json();
  if (result.errors?.length) {
    console.error(`GraphQL errors in ${operationName}:`, result.errors);
  }
  return result;
}

export async function request<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  ...args: RequestArgs<TVariables>
): Promise<GraphQLResult<TResult>> {
  return send(document, {}, args);
}

export async function authRequest<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  ...args: RequestArgs<TVariables>
): Promise<GraphQLResult<TResult>> {
  return send(document, await getAuthHeaders(), args);
}
