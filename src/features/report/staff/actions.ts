"use server";

import { refresh } from "next/cache";
import { ReportDecision } from "@/graphql/enums.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { DecideReportDocument } from "./actions.generated";

export async function dismissReports(owner: Owner, caseId: string, lastReportNumber: number) {
  const input = { caseId, lastReportNumber, decision: ReportDecision.DISMISS };
  const outcome = await change(owner, DecideReportDocument, { input });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
