import { readFor, readRoute } from "@/lib/graphql/read-for";
import { CurrentUserDocument, type CurrentUserQueryVariables } from "@/components/auth/reads/current-user.generated";

export const GET = readRoute((variables: CurrentUserQueryVariables) =>
  readFor("person", CurrentUserDocument, variables, ({ me }) => me),
);
