import { env } from "@/lib/env";
import { GRAPHQL_PATH } from "@/lib/graphql-config";
import { ErrorClassification } from "@/lib/graphql-error-classification";
import { readToken, SignedOutError } from "./access-token";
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

interface AuthHeaders {
  Authorization?: string;
}

function isUnauthorized({ extensions }: GraphQLError) {
  return extensions?.classification === ErrorClassification.UNAUTHORIZED;
}

function isTimeout(error: unknown) {
  return error instanceof Error && error.name === "TimeoutError";
}

export async function sendWithToken<TAnswer extends { errors?: GraphQLError[] }>(
  send: (authHeaders: AuthHeaders) => Promise<Response>,
  read: (response: Response) => Promise<TAnswer>,
): Promise<TAnswer> {
  const result = await readToken();
  if (result.kind === "noSession") return read(await send({}));
  if (result.kind === "refused") throw new SignedOutError();
  if (result.kind === "unavailable") throw new Error("The access token could not be fetched");

  let isAccepted = false;
  try {
    const response = await send({ Authorization: `Bearer ${result.token}` });
    isAccepted = response.status !== 401;
    const answer = await read(response);
    if (answer.errors?.some(isUnauthorized)) isAccepted = false;
    return answer;
  } catch (error) {
    if (isTimeout(error)) isAccepted = true;
    throw error;
  } finally {
    if (isAccepted) await result.keep();
  }
}

function send<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  authHeaders: AuthHeaders,
  [variables, options]: RequestArgs<TVariables>,
) {
  return fetch(env.API_SERVER_URL + GRAPHQL_PATH, {
    ...options,
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ query: document, operationName: operationNameOf(document), variables }),
  });
}

async function read<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  response: Response,
): Promise<GraphQLResult<TResult>> {
  const operationName = operationNameOf(document);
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
  return read(document, await send(document, {}, args));
}

export async function authRequest<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  ...args: RequestArgs<TVariables>
): Promise<GraphQLResult<TResult>> {
  return sendWithToken(
    (authHeaders) => send(document, authHeaders, args),
    (response) => read(document, response),
  );
}
