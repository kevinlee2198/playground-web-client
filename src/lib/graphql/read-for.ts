import type { NextRequest } from "next/server";
import { parseClassification } from "./error-classification";
import type { GraphQLError } from "./exchange";
import { authExchange } from "./request";
import type { TypedDocument } from "./typed-document";

export type ReadResult<TAnswer> =
  | { kind: "loaded"; data: TAnswer }
  | { kind: "signIn" }
  | { kind: "notFound" }
  | { kind: "failed" };

export type ReadRoute<TVariables, TAnswer> = ((request: NextRequest) => Promise<Response>) & {
  readonly __types: (variables: TVariables) => TAnswer;
};

function saysNotFound({ extensions }: GraphQLError) {
  return ["NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"].includes(
    parseClassification(extensions?.classification),
  );
}

export async function readFor<TResult, TVariables, TAnswer>(
  needs: "person" | "anyone",
  document: TypedDocument<TResult, TVariables>,
  variables: NoInfer<TVariables>,
  pick: (data: TResult) => TAnswer | null | undefined,
): Promise<ReadResult<TAnswer>> {
  const answer = await authExchange(document, variables, {
    auth: needs === "person" ? "required" : "optional",
  });
  if (answer.kind === "signedOut") return { kind: "signIn" };
  if (answer.kind !== "answer") return { kind: "failed" };

  const data = answer.data && pick(answer.data);
  if (data != null) return { kind: "loaded", data };
  return { kind: answer.errors.every(saysNotFound) ? "notFound" : "failed" };
}

export function readRoute<TVariables, TAnswer>(
  read: (variables: TVariables) => Promise<ReadResult<TAnswer>>,
): ReadRoute<TVariables, TAnswer> {
  const route = async (request: NextRequest) => {
    let variables: TVariables;
    try {
      variables =
        request.method === "POST"
          ? await request.json()
          : JSON.parse(request.nextUrl.searchParams.get("variables") ?? "");
    } catch {
      return new Response(null, { status: 400 });
    }
    return Response.json(await read(variables), { headers: { "Cache-Control": "no-store" } });
  };
  return route as ReadRoute<TVariables, TAnswer>;
}
