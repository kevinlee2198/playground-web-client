import { readFor, readRoute } from "@/lib/graphql/read-for";
import { GuestsDocument, type GuestsQueryVariables } from "@/features/game-page/reads/guests.generated";

export const GET = readRoute((variables: GuestsQueryVariables) =>
  readFor("person", GuestsDocument, variables, ({ me }) => me.guests),
);
