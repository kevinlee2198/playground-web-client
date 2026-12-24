import { jsonToGraphQLQuery } from "json-to-graphql-query";
import { parseClassification } from "./graphql/error-classification";
import { type Auth, exchange, type GraphQLError, type RequestOptions } from "./graphql/exchange";
import { resultOf } from "./graphql/request";

interface GraphQLResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  errors: GraphQLError[];
}

async function send(
  operation: { query: object } | { mutation: object },
  auth: Auth,
  options?: RequestOptions,
): Promise<GraphQLResponse> {
  const body = { query: jsonToGraphQLQuery(operation) };
  const { data, errors = [] } = resultOf(
    await exchange(body, { ...options, auth }),
    "GraphQL request",
    options?.signal,
  );
  if (errors.length) {
    console.error(
      "GraphQL errors:",
      errors.map(({ extensions }) => parseClassification(extensions?.classification)),
    );
  }
  return { data, errors };
}

function query(query: object, options?: RequestOptions) {
  return send({ query }, "none", options);
}

function authQuery(query: object, options?: RequestOptions) {
  return send({ query }, "optional", options);
}

function authMutate(mutation: object, options?: RequestOptions) {
  return send({ mutation }, "optional", options);
}

export { authMutate, authQuery, query };
export type { GraphQLResponse };
