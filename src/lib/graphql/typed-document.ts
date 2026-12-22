export type TypedDocument<TResult, TVariables> = string & {
  readonly __types: (variables: TVariables) => TResult;
};

export function operationNameOf(document: string): string {
  return /^\w+ (\w+)/.exec(document)![1];
}
