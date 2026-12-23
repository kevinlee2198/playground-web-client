export type TypedDocument<TResult, TVariables> = string & {
  readonly __types: (variables: TVariables) => TResult;
};

export function isMutation(document: string): boolean {
  return /^(?:[\s,]|#[^\n\r]*[\n\r])*mutation\b/.test(document);
}

export function operationNameOf(document: string): string {
  return /^\w+ (\w+)/.exec(document)![1];
}
