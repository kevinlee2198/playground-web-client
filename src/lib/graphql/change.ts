import { refresh } from "next/cache";
import { isUnauthorized } from "./exchange";
import { authExchange } from "./request";
import { operationNameOf, type TypedDocument } from "./typed-document";

export type Owner = string | null;

export type ChangeError = {
  __typename: "RefusedError" | "InputError" | "RateLimitedError";
  reference: string;
  message?: never;
};

export type Outcome<TData, TError> =
  | { kind: "worked"; data: TData }
  | { kind: "refused"; error: TError }
  | { kind: "signIn" }
  | { kind: "differentPerson" }
  | { kind: "failed" };

type SuccessName = `${string}Response`;
type MemberOf<TResult> = NonNullable<TResult[keyof TResult]>;
type DataOf<TResult> = Extract<MemberOf<TResult>, { __typename: SuccessName }>;
type ErrorOf<TResult> = Exclude<MemberOf<TResult>, { __typename: SuccessName }>;
type Answered<TResult> = DataOf<TResult> | (ErrorOf<TResult> & ChangeError);

function isSuccess<TResult>(member: Answered<TResult>): member is DataOf<TResult> {
  return member.__typename.endsWith("Response");
}

export async function change<TResult, TVariables>(
  owner: Owner,
  document: [ErrorOf<TResult>] extends [ChangeError] ? TypedDocument<TResult, TVariables> : never,
  variables: NoInfer<TVariables>,
): Promise<Outcome<DataOf<TResult>, ErrorOf<TResult>>> {
  const answer = await authExchange<TResult, TVariables>(document, variables, { auth: { owner } });
  switch (answer.kind) {
    case "signedOut":
      return { kind: "signIn" };
    case "someoneElse":
      return { kind: "differentPerson" };
    case "notAccepted":
    case "unavailable":
    case "unanswered":
      return { kind: "failed" };
  }

  const [member] = Object.values(answer.data ?? {}) as (Answered<TResult> | null)[];
  if (!member) return { kind: answer.errors.some(isUnauthorized) ? "signIn" : "failed" };
  if (isSuccess<TResult>(member)) return { kind: "worked", data: member };

  console.warn(
    `GraphQL request ${operationNameOf(document)}: ${member.__typename} (${member.reference})`,
  );
  if (member.__typename === "RefusedError") refresh();
  return { kind: "refused", error: member };
}
