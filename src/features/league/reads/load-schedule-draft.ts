import { readFor } from "@/lib/graphql/read-for";
import { ScheduleDraftDocument, type ScheduleDraftQueryVariables } from "./schedule-draft.generated";

export function loadScheduleDraft(variables: ScheduleDraftQueryVariables) {
  return readFor(
    "person",
    ScheduleDraftDocument,
    variables,
    ({ league }) => league?.season?.scheduleDraft,
  );
}
