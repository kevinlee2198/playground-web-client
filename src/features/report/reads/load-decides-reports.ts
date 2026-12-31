import { readFor } from "@/lib/graphql/read-for";
import {
  DecidesReportsDocument,
  type DecidesReportsQueryVariables,
} from "./decides-reports.generated";

export function loadDecidesReports(variables: DecidesReportsQueryVariables) {
  return readFor("person", DecidesReportsDocument, variables, ({ me }) => me.decidesReports);
}
