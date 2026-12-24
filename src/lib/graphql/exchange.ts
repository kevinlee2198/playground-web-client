import { unstable_rethrow } from "next/navigation";
import { rememberSessionEnd } from "@/lib/auth";
import { env } from "@/lib/env";
import { GRAPHQL_PATH } from "@/lib/graphql-config";
import { currentCookieHeaders, readToken } from "./access-token";
import { parseClassification } from "./error-classification";
import { isMutation } from "./typed-document";

export interface GraphQLError {
  message: string;
  locations: { line: number; column: number }[];
  path: (string | number)[];
  extensions: { classification: string; [key: string]: unknown };
}

export type Exchange<TResult> =
  | { kind: "answer"; data: TResult | null; errors: GraphQLError[] }
  | { kind: "notAccepted"; reference: string | null }
  | { kind: "signedOut"; session: string | null }
  | { kind: "someoneElse" }
  | { kind: "unavailable" }
  | { kind: "unanswered"; reference: string | null };

export type Auth = "none" | "optional" | "required" | { owner: string | null };

export interface RequestOptions {
  signal?: AbortSignal;
  cache?: "force-cache" | "no-store";
  next?: { revalidate?: false | 0 | number; tags?: string[] };
}

interface RequestBody {
  query: string;
  operationName?: string;
  variables?: unknown;
}

interface GraphQLBody<TResult> {
  data?: TResult | null;
  errors?: GraphQLError[];
}

type Permission =
  | { kind: "send"; token?: string; keep?: () => Promise<void> }
  | Extract<Exchange<never>, { kind: "signedOut" | "someoneElse" | "unavailable" }>;

const TIME_LIMIT_MS = 30_000;
const GRAPHQL_TYPES = ["application/graphql-response+json", "application/json"];
const PROBLEM_TYPE = "application/problem+json";

async function permissionFor(auth: Auth, query: string): Promise<Permission> {
  const owner = typeof auth === "object" ? auth.owner : undefined;
  const needsSession = auth === "required" || owner != null || isMutation(query);
  if (needsSession && (auth === "none" || owner === null)) {
    return { kind: "signedOut", session: null };
  }
  if (auth === "none") return { kind: "send" };

  const result = await readToken();
  switch (result.kind) {
    case "noSession":
      return needsSession ? { kind: "signedOut", session: null } : { kind: "send" };
    case "refused":
      await rememberSessionEnd(await currentCookieHeaders());
      return { kind: "signedOut", session: result.session };
    case "unavailable":
      return { kind: "unavailable" };
    case "token":
      return owner != null && result.subject !== owner
        ? { kind: "someoneElse" }
        : { kind: "send", token: result.token, keep: result.keep };
  }
}

function isGraphQL<TResult>(body: GraphQLBody<TResult> | null): body is GraphQLBody<TResult> {
  return body?.data !== undefined || Array.isArray(body?.errors);
}

function contentTypeOf({ headers }: Response) {
  return headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
}

async function graphQLBodyOf<TResult>(response: Response): Promise<GraphQLBody<TResult> | null> {
  if (!GRAPHQL_TYPES.includes(contentTypeOf(response))) return null;
  const body: GraphQLBody<TResult> | null = response.ok
    ? await response.json()
    : await response.json().catch(() => null);
  return isGraphQL(body) ? body : null;
}

function exchangeOf<TResult>(
  response: Response,
  body: GraphQLBody<TResult> | null,
): Exchange<TResult> {
  const { ok, status } = response;
  if (body && ok) return { kind: "answer", data: body.data ?? null, errors: body.errors ?? [] };
  if (body && status === 400) return { kind: "notAccepted", reference: null };
  return status === 401 || (status === 503 && contentTypeOf(response) === PROBLEM_TYPE)
    ? { kind: "unavailable" }
    : { kind: "unanswered", reference: null };
}

export function isUnauthorized({ extensions }: GraphQLError) {
  return parseClassification(extensions?.classification) === "UNAUTHORIZED";
}

function isTimeout(error: unknown) {
  return error instanceof Error && error.name === "TimeoutError";
}

function causeOf(error: unknown) {
  if (!(error instanceof Error)) return "unknown error";
  const { cause } = error;
  const hasCode = cause instanceof Error && "code" in cause && typeof cause.code === "string";
  return hasCode ? `${error.name} ${cause.code}` : error.name;
}

function logFailure({ operationName }: RequestBody, failure: string, cause: string) {
  const request = operationName ? `GraphQL request ${operationName}` : "GraphQL request";
  console.error(`${request}: ${failure} (${cause})`);
}

export async function exchange<TResult>(
  body: RequestBody,
  { auth, signal, ...cacheOptions }: RequestOptions & { auth: Auth },
): Promise<Exchange<TResult>> {
  const limit = AbortSignal.timeout(TIME_LIMIT_MS);
  let shouldKeep = false;
  let keep: (() => Promise<void>) | undefined;
  try {
    const permission = await permissionFor(auth, body.query);
    if (permission.kind !== "send") return permission;
    keep = permission.keep;

    const response = await fetch(env.API_SERVER_URL + GRAPHQL_PATH, {
      ...cacheOptions,
      signal: signal ? AbortSignal.any([limit, signal]) : limit,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(permission.token && { Authorization: `Bearer ${permission.token}` }),
      },
      body: JSON.stringify(body),
    });
    shouldKeep = response.status !== 401;
    const answer = await graphQLBodyOf<TResult>(response);
    if (answer?.errors?.some(isUnauthorized)) shouldKeep = false;
    const result = exchangeOf(response, answer);
    if (result.kind !== "answer") logFailure(body, result.kind, `HTTP ${response.status}`);
    return result;
  } catch (error) {
    unstable_rethrow(error);
    if (isTimeout(error)) shouldKeep = true;
    logFailure(body, "unanswered", causeOf(error));
    return { kind: "unanswered", reference: null };
  } finally {
    try {
      if (shouldKeep) await keep?.();
    } catch (error) {
      logFailure(body, "session not stored", causeOf(error));
    }
  }
}
