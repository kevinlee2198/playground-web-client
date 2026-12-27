"use server";

import { change, type Owner } from "@/lib/graphql/change";
import { ReadNotificationsDocument } from "./actions.generated";

export async function markNotificationsRead(owner: Owner, upTo: string) {
  return change(owner, ReadNotificationsDocument, { input: { upTo } });
}
