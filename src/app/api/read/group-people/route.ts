import { readFor, readRoute } from "@/lib/graphql/read-for";
import {
  GroupPeopleDocument,
  type GroupPeopleQueryVariables,
} from "@/features/game-page/reads/group-people.generated";

export const GET = readRoute((variables: GroupPeopleQueryVariables) =>
  readFor("person", GroupPeopleDocument, variables, ({ group }) => group?.members),
);
