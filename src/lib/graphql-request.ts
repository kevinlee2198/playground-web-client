import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { env } from "./env";
import { GRAPHQL_PATH } from "./graphql-config";
import { ErrorClassification } from "./graphql-error-classification";
import { getAuthHeaders } from "./graphql/auth-headers";
import type { GraphQLError } from "./graphql/request";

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

class GraphQLHttpError extends Error {
  constructor(
    readonly status: number,
    statusText: string,
  ) {
    super(`GraphQL request failed with status ${status} ${statusText}`);
  }
}

async function fetchData<T>(
  data: string,
  inputHeaders?: object,
  options?: NextFetchOptions,
): Promise<T> {
  const response = await fetch(buildRequestObject(data, inputHeaders), options);
  if (!response.ok) {
    throw new GraphQLHttpError(response.status, response.statusText);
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

function hasUnauthorizedError(response: GraphQLResponse): boolean {
  return (
    response.errors?.some(
      (e) => e.extensions?.classification === ErrorClassification.UNAUTHORIZED,
    ) ?? false
  );
}

export {
  authMutate,
  authQuery,
  ErrorClassification,
  GraphQLHttpError,
  hasUnauthorizedError,
  mutate,
  query,
};
export type { GraphQLResponse, NextFetchOptions };
