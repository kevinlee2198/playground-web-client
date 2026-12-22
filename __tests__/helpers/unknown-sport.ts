import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";

export const unknownSport = {
  sportType: "CRICKET" as SportType,
  metadata: { __typename: "CricketGameMetadata" } as unknown as GameMetadataFragment,
};
