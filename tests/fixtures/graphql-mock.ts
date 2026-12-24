import type { NextFixture } from "next/experimental/testmode/playwright";
import type { GraphQLResult } from "@/lib/graphql/request";
import { operationNameOf, type TypedDocument } from "@/lib/graphql/typed-document";

export type FetchHandler = Parameters<NextFixture["onFetch"]>[0];

type GraphQLRequestBody = {
  query: string;
  operationName?: string;
  variables?: Record<string, unknown>;
};

type GraphQLOperation = {
  field: string | null;
  query: string;
  variables: Record<string, unknown> | undefined;
  headers: Headers;
};

export type Answer = FetchHandler & {
  operationName: string;
  optional: boolean;
  used: boolean;
  failure: string | null;
};

function extractOperationField(queryString: string): string | null {
  const match = queryString.match(
    /(?:query|mutation)?\s*(?:\w+\s*)?\{[\s]*(\w+)/,
  );
  return match?.[1] ?? null;
}

function isGraphQLRequest(request: Request) {
  return (
    request.method === "POST" &&
    new URL(request.url).pathname.endsWith("/graphql")
  );
}

function handleGraphQL(
  resolve: (body: GraphQLRequestBody, headers: Headers) => unknown,
): FetchHandler {
  return async (request) => {
    if (!isGraphQLRequest(request)) return undefined;
    try {
      const answer = await resolve(await request.json(), request.headers);
      if (answer === undefined) return undefined;
      return answer instanceof Response ? answer : Response.json(answer);
    } catch (error) {
      return new Response(String(error), { status: 500 });
    }
  };
}

export function answerGraphQL(
  resolve: (operation: GraphQLOperation) => unknown,
): FetchHandler {
  return handleGraphQL(({ query, operationName, variables }, headers) =>
    operationName
      ? undefined
      : resolve({
          field: extractOperationField(query),
          query,
          variables,
          headers,
        }),
  );
}

export function answer<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  resolve: (
    variables: TVariables,
    headers: Headers,
  ) =>
    | NoInfer<GraphQLResult<TResult>>
    | Response
    | Promise<NoInfer<GraphQLResult<TResult>> | Response>,
  { optional = false } = {},
): Answer {
  const operationName = operationNameOf(document);
  const handler: Answer = Object.assign(
    handleGraphQL(async (body, headers) => {
      if (body.operationName !== operationName) return undefined;
      try {
        const response = await resolve((body.variables ?? {}) as TVariables, headers);
        handler.used = true;
        return response;
      } catch (error) {
        handler.failure = String(error);
        throw error;
      }
    }),
    { operationName, optional, used: false, failure: null },
  );
  return handler;
}

export function eventPayload<TResult, TVariables>(
  _document: TypedDocument<TResult, TVariables>,
  data: NoInfer<TResult>,
): GraphQLResult<TResult> {
  return { data };
}

function isAnswer(handler: FetchHandler): handler is Answer {
  return "operationName" in handler;
}

export function trackAnswers() {
  const answers: Answer[] = [];
  const unanswered = new Set<string>();

  return {
    refuseUnanswered: handleGraphQL(({ operationName }) => {
      if (!operationName) return undefined;
      unanswered.add(operationName);
      return new Response(`No answer for ${operationName}`, { status: 500 });
    }),

    track(handler: FetchHandler) {
      if (isAnswer(handler)) answers.push(handler);
    },

    problems({ ignoreUnused }: { ignoreUnused: boolean }): string[] {
      return [
        ...[...unanswered].map((name) => `No answer for ${name}`),
        ...answers.flatMap(({ operationName, optional, used, failure }) => {
          if (failure) return `The answer for ${operationName} threw ${failure}`;
          if (used || optional || ignoreUnused) return [];
          return `Unused answer for ${operationName}`;
        }),
      ];
    },
  };
}
