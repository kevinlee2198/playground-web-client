import { readFor } from "@/lib/graphql/read-for";
import { GroupDatesDocument, type GroupDatesQueryVariables } from "./group-dates.generated";

export function loadGroupDates(variables: GroupDatesQueryVariables) {
  return readFor("person", GroupDatesDocument, variables, ({ group }) => group?.games);
}
