import { readFor } from "@/lib/graphql/read-for";
import { DecidesReportsDocument } from "./decides-reports.generated";

export function loadDecidesReports() {
  return readFor("person", DecidesReportsDocument, {}, ({ me }) => me.decidesReports);
}
