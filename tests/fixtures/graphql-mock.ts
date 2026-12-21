import type { NextFixture } from "next/experimental/testmode/playwright";

export type FetchHandler = Parameters<NextFixture["onFetch"]>[0];

type GraphQLOperation = {
  field: string | null;
  query: string;
  variables: Record<string, unknown> | undefined;
  headers: Headers;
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

export function answerGraphQL(
  resolve: (operation: GraphQLOperation) => unknown,
): FetchHandler {
  return async (request) => {
    if (!isGraphQLRequest(request)) return undefined;
    try {
      const { query, variables } = (await request.json()) as {
        query: string;
        variables?: Record<string, unknown>;
      };
      const answer = await resolve({
        field: extractOperationField(query),
        query,
        variables,
        headers: request.headers,
      });
      if (answer === undefined) return undefined;
      return answer instanceof Response ? answer : Response.json(answer);
    } catch (error) {
      return new Response(String(error), { status: 500 });
    }
  };
}
