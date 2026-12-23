import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { env } from "./env";
import { GRAPHQL_PATH } from "./graphql-config";
import { ErrorClassification } from "./graphql-error-classification";
import { type GraphQLError, sendWithToken } from "./graphql/request";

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

function send(data: string, inputHeaders?: object, options?: NextFetchOptions) {
  return fetch(buildRequestObject(data, inputHeaders), options);
}

async function read(response: Response): Promise<GraphQLResponse> {
  if (!response.ok) {
    throw new GraphQLHttpError(response.status, response.statusText);
  }
  return response.json();
}

function queryBody(query: object) {
  return JSON.stringify({ query: jsonToGraphQLQuery({ query }) });
}

function mutationBody(mutation: object) {
  return JSON.stringify({ query: jsonToGraphQLQuery({ mutation }) });
}

async function query(
  query: object,
  headers?: object,
  options?: NextFetchOptions,
): Promise<GraphQLResponse> {
  return read(await send(queryBody(query), headers, options));
}

async function authQuery(q: object, options?: NextFetchOptions) {
  return sendWithToken((authHeaders) => send(queryBody(q), authHeaders, options), read);
}

async function authMutate(m: object, options?: NextFetchOptions) {
  return sendWithToken((authHeaders) => send(mutationBody(m), authHeaders, options), read);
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
  query,
};
export type { GraphQLResponse, NextFetchOptions };
