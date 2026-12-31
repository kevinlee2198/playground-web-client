import { readFor } from "@/lib/graphql/read-for";
import {
  ReportDecisionsDocument,
  type ReportDecisionsQueryVariables,
} from "./report-decisions.generated";

export function loadReportDecisions(variables: ReportDecisionsQueryVariables) {
  return readFor(
    "person",
    ReportDecisionsDocument,
    variables,
    ({ reportDecisions }) => reportDecisions,
  );
}
