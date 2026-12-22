import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadata } from "@/lib/types/game";

export const unknownSport = {
  sportType: "CRICKET" as SportType,
  metadata: { __typename: "CricketGameMetadata" } as unknown as GameMetadata,
};
