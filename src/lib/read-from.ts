import type { ReadResult, ReadRoute } from "@/lib/graphql/read-for";

type VariablesOf<TRoute> = TRoute extends ReadRoute<infer TVariables, unknown> ? TVariables : never;
type AnswerOf<TRoute> = TRoute extends ReadRoute<never, infer TAnswer> ? TAnswer : never;

const TIME_LIMIT_MS = 40_000;

export function failureOf(...results: ReadResult<unknown>[]) {
  if (results.some(({ kind }) => kind === "signIn")) return "signIn";
  return results.every(({ kind }) => kind === "loaded") ? null : "failed";
}

export function readFrom<TRoute>(
  path: string,
  method: "GET" | "POST" = "GET",
): (
  variables: VariablesOf<TRoute>,
  signal?: AbortSignal,
) => Promise<ReadResult<AnswerOf<TRoute>>> {
  return async (variables, signal) => {
    const body = JSON.stringify(variables);
    const limit = AbortSignal.timeout(TIME_LIMIT_MS);
    try {
      const init = { signal: signal ? AbortSignal.any([limit, signal]) : limit };
      const response = await (method === "POST"
        ? fetch(path, { ...init, method, body })
        : fetch(`${path}?${new URLSearchParams({ variables: body })}`, init));
      return response.ok ? await response.json() : { kind: "failed" };
    } catch {
      return { kind: "failed" };
    }
  };
}
