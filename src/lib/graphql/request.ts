import { SignedOutError } from "./access-token";
import { parseClassification } from "./error-classification";
import {
  type Auth,
  exchange,
  type Exchange,
  type GraphQLError,
  type RequestOptions,
} from "./exchange";
import { operationNameOf, type TypedDocument } from "./typed-document";

export interface GraphQLResult<TResult> {
  data: TResult | null;
  errors?: GraphQLError[];
}

type RequestArgs<TVariables> =
  Record<string, never> extends TVariables
    ? [variables?: TVariables, options?: RequestOptions]
    : [variables: TVariables, options?: RequestOptions];

export async function authExchange<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  variables: TVariables | undefined,
  options: RequestOptions & { auth: Auth },
): Promise<Exchange<TResult>> {
  const operationName = operationNameOf(document);
  const answer = await exchange<TResult>({ query: document, operationName, variables }, options);
  if (answer.kind === "answer" && answer.errors.length) {
    console.error(
      `GraphQL errors in ${operationName}:`,
      answer.errors.map(({ extensions }) => parseClassification(extensions?.classification)),
    );
  }
  return answer;
}

export function resultOf<TResult>(
  answer: Exchange<TResult>,
  request: string,
  signal?: AbortSignal,
): GraphQLResult<TResult> {
  switch (answer.kind) {
    case "answer":
      return { data: answer.data, errors: answer.errors.length ? answer.errors : undefined };
    case "signedOut":
      throw new SignedOutError(answer.session);
    default:
      signal?.throwIfAborted();
      throw new Error(`${request} failed: ${answer.kind}`);
  }
}

async function send<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  [variables, options]: RequestArgs<TVariables>,
  auth: Auth,
): Promise<GraphQLResult<TResult>> {
  return resultOf(
    await authExchange(document, variables, { ...options, auth }),
    `GraphQL request ${operationNameOf(document)}`,
    options?.signal,
  );
}

export function request<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  ...args: RequestArgs<TVariables>
): Promise<GraphQLResult<TResult>> {
  return send(document, args, "none");
}

export function authRequest<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  ...args: RequestArgs<TVariables>
): Promise<GraphQLResult<TResult>> {
  return send(document, args, "optional");
}
