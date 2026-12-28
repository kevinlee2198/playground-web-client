import { parseClassification } from "./error-classification";
import { type Auth, exchange, type Exchange } from "./exchange";
import { operationNameOf, type TypedDocument } from "./typed-document";

export async function authExchange<TResult, TVariables>(
  document: TypedDocument<TResult, TVariables>,
  variables: TVariables,
  { auth }: { auth: Auth },
): Promise<Exchange<TResult>> {
  const operationName = operationNameOf(document);
  const answer = await exchange<TResult>({ query: document, operationName, variables }, { auth });
  if (answer.kind === "answer" && answer.errors.length) {
    console.error(
      `GraphQL errors in ${operationName}:`,
      answer.errors.map(({ extensions }) => parseClassification(extensions?.classification)),
    );
  }
  return answer;
}
