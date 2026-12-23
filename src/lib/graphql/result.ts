import type { AuthorizationErrorFieldsFragment } from "@/graphql/errors.generated";
import {
  type MutationError,
  mutationErrorFromGraphQLErrors,
  MutationErrorType,
} from "@/lib/graphql-result";
import type { GraphQLResult } from "./request";

type UnionMember = { __typename: string };

type ErrorMember = UnionMember & {
  message: string;
  field?: string | null;
  code?: string | null;
  authorizationErrorType?: string | null;
};

type AuthorizationErrorName =
  AuthorizationErrorFieldsFragment["authorizationErrorType"];

type CompleteError<TError extends UnionMember> =
  TError["__typename"] extends AuthorizationErrorName
    ? ErrorMember & { authorizationErrorType: string }
    : ErrorMember;

type IncompleteError<TError extends UnionMember> = TError extends UnionMember
  ? TError extends CompleteError<TError>
    ? never
    : TError
  : never;

export type MutationFailure<TError> = MutationError & { error: TError | null };

export function mutationUnion<
  TField extends string,
  TUnion extends UnionMember,
>(
  response: GraphQLResult<Record<TField, TUnion>>,
  field: TField,
): { success: true; union: TUnion } | MutationFailure<never> {
  if (response.errors?.length) {
    return { ...mutationErrorFromGraphQLErrors(response.errors), error: null };
  }
  const union = response.data?.[field];
  if (union) return { success: true, union };

  return {
    success: false,
    errorType: MutationErrorType.UNEXPECTED_ERROR,
    message: "Unexpected response",
    isAuthorizationError: false,
    field: null,
    code: null,
    error: null,
  };
}

export function mutationResult<
  TField extends string,
  TUnion extends UnionMember,
  TSuccess extends TUnion["__typename"],
>(
  response: GraphQLResult<Record<TField, TUnion>>,
  field: TField,
  successType: [
    IncompleteError<Exclude<TUnion, { __typename: TSuccess }>>,
  ] extends [never]
    ? TSuccess
    : never,
):
  | { success: true; data: Extract<TUnion, { __typename: TSuccess }> }
  | MutationFailure<Exclude<TUnion, { __typename: TSuccess }>> {
  const result = mutationUnion(response, field);
  if (!result.success) return result;

  const { union } = result;
  if (union.__typename === successType) {
    return {
      success: true,
      data: union as Extract<TUnion, { __typename: TSuccess }>,
    };
  }

  const error = union as Exclude<TUnion, { __typename: TSuccess }> &
    ErrorMember;
  return {
    success: false,
    errorType: error.__typename,
    message: error.message,
    isAuthorizationError: error.authorizationErrorType != null,
    field: error.field ?? null,
    code: error.code ?? null,
    error,
  };
}

export function actionFailure({ errorType, message }: MutationError) {
  return { success: false as const, errorType, message };
}

export function unexpectedFailure(message: string) {
  return {
    success: false as const,
    errorType: MutationErrorType.UNEXPECTED_ERROR,
    message,
  };
}
