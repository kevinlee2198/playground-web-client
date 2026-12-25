import type { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment, SideScoreFragment } from "@/graphql/game.generated";
import { mockTeam } from "../../tests/fixtures/mock-data/games";

export const unknownSport = {
  sportType: "CRICKET" as SportType,
  metadata: { __typename: "CricketGameMetadata" } as unknown as GameMetadataFragment,
};

export const unknownScore = { __typename: "CricketScore" } as unknown as SideScoreFragment;

export const unknownScoreSides = {
  edges: [
    { node: mockTeam({ id: "10", name: "Team Alpha", score: unknownScore }) },
    { node: mockTeam({ id: "11", name: "Team Beta", score: unknownScore }) },
  ],
};
