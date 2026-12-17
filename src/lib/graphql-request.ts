import { isAPIError } from "better-auth/api";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { headers } from "next/headers";
import { auth, getKeycloakTokens, KEYCLOAK_UNAVAILABLE } from "./auth";
import { env } from "./env";
import { GRAPHQL_PATH } from "./graphql-config";
import { ErrorClassification } from "./graphql-error-classification";

function buildRequestObject(
  data: BodyInit,
  inputHeaders: object = {},
): Request {
  const baseUrl = env.API_SERVER_URL + GRAPHQL_PATH;

  return new Request(baseUrl, {
    method: "POST",
    mode: "cors",
    headers: {
      "Content-Type": "application/json",
      ...inputHeaders,
    },
    body: data,
  });
}

async function fetchData<T>(
  data: string,
  inputHeaders?: object,
  options?: NextFetchOptions,
): Promise<T> {
  const response = await fetch(buildRequestObject(data, inputHeaders), options);
  if (!response.ok) {
    throw new Error(
      `GraphQL request failed with status ${response.status} ${response.statusText}`,
    );
  }
  return response.json();
}

async function query(
  query: object,
  headers?: object,
  options?: NextFetchOptions,
): Promise<GraphQLResponse> {
  const body = JSON.stringify({
    query: jsonToGraphQLQuery({ query }),
  });
  return fetchData(body, headers, options);
}

async function mutate(
  mutation: object,
  headers: object,
  options?: NextFetchOptions,
): Promise<GraphQLResponse> {
  const body = JSON.stringify({
    query: jsonToGraphQLQuery({ mutation }),
  });
  return fetchData(body, headers, options);
}

async function getAuthHeaders() {
  const reqHeaders = await headers();
  const session = await auth.api.getSession({ headers: reqHeaders });

  if (!session?.user?.id) {
    return {};
  }

  try {
    const tokenResponse = await getKeycloakTokens(reqHeaders);

    if (!tokenResponse?.accessToken) {
      console.warn(
        "[getAuthHeaders] Token empty despite valid session — stale session",
      );
      return {};
    }

    return { Authorization: `Bearer ${tokenResponse.accessToken}` };
  } catch (error) {
    if (isAPIError(error) && KEYCLOAK_UNAVAILABLE.has(error.body?.code ?? "")) {
      throw error;
    }
    console.warn(
      "[getAuthHeaders] Token fetch failed:",
      error instanceof Error ? error.message : String(error),
    );
    return {};
  }
}

async function authQuery(q: object, options?: NextFetchOptions) {
  const h = await getAuthHeaders();
  return query(q, h, options);
}

async function authMutate(m: object, options?: NextFetchOptions) {
  const h = await getAuthHeaders();
  return mutate(m, h, options);
}

interface NextFetchOptions {
  cache?: "force-cache" | "no-store";
  next?: {
    revalidate?: false | 0 | number;
    tags?: [string];
  };
}

interface GraphQLResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  errors: GraphQLError[];
}

interface GraphQLError {
  message: string;
  locations: { line: number; column: number }[];
  path: (string | number)[];
  extensions: GraphQLErrorExtensions;
}

interface GraphQLErrorExtensions {
  classification: ErrorClassification;
  [key: string]: unknown;
}

function hasUnauthorizedError(response: GraphQLResponse): boolean {
  return (
    response.errors?.some(
      (e) => e.extensions?.classification === ErrorClassification.UNAUTHORIZED,
    ) ?? false
  );
}

export { authMutate, authQuery, ErrorClassification, hasUnauthorizedError, mutate, query };
export type { GraphQLError, GraphQLErrorExtensions, GraphQLResponse, NextFetchOptions };
