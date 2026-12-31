import type { loadAccountState as LoadAccountState } from "@/components/auth/load-account-state";
import { AccountState } from "@/graphql/enums.generated";

export async function loadAccountState(): ReturnType<typeof LoadAccountState> {
  return { kind: "loaded", data: AccountState.ACTIVE };
}
