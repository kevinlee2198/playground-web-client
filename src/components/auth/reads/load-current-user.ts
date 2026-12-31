import { loadAccountState } from "@/components/auth/load-account-state";
import { AccountState } from "@/graphql/enums.generated";
import { readFor, type ReadResult } from "@/lib/graphql/read-for";
import {
  CurrentUserDocument,
  type CurrentUserQuery,
  type CurrentUserQueryVariables,
} from "./current-user.generated";

/** Null is somebody who is signed in and has no account. */
export async function loadCurrentUser(
  variables: CurrentUserQueryVariables,
): Promise<ReadResult<CurrentUserQuery["me"] | null>> {
  const person = await readFor("person", CurrentUserDocument, variables, ({ me }) => me);
  if (person.kind !== "failed") return person;
  const account = await loadAccountState();
  const hasNoAccount = account.kind === "loaded" && account.data !== AccountState.ACTIVE;
  return hasNoAccount ? { kind: "loaded", data: null } : person;
}
