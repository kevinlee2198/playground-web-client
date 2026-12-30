"use server";

import type { ReportInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { ReportDocument } from "./actions.generated";

export async function report(owner: Owner, input: ReportInput) {
  return change(owner, ReportDocument, { input });
}
