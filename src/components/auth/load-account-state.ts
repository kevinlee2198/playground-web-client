import { readFor } from "@/lib/graphql/read-for";
import { MyAccountDocument } from "./my-account.generated";

export function loadAccountState() {
  return readFor("person", MyAccountDocument, {}, ({ myAccount }) => myAccount?.state);
}
