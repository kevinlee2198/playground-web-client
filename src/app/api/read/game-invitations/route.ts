import { readFor, readRoute } from "@/lib/graphql/read-for";
import {
  GameInvitationsDocument,
  type GameInvitationsQueryVariables,
} from "@/features/game-page/reads/game-invitations.generated";

export const GET = readRoute((variables: GameInvitationsQueryVariables) =>
  readFor("person", GameInvitationsDocument, variables, ({ game }) => game),
);
