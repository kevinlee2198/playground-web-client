import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment, SideScoreFragment } from "@/graphql/game.generated";
import { teamSides } from "./team-sides";

export const unknownSport = {
  sportType: "CRICKET" as SportType,
  metadata: { __typename: "CricketGameMetadata" } as unknown as GameMetadataFragment,
};

export const unknownScore = { __typename: "CricketScore" } as unknown as SideScoreFragment;

export const unknownScoreSides = teamSides(unknownScore, unknownScore);
