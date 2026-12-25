import type { SideScoreFragment } from "@/graphql/game.generated";
import { mockTeam } from "../../tests/fixtures/mock-data/games";

export function teamSides(scoreA: SideScoreFragment | null, scoreB: SideScoreFragment | null) {
  return {
    edges: [
      { node: mockTeam({ id: "10", name: "Team Alpha", score: scoreA }) },
      { node: mockTeam({ id: "11", name: "Team Beta", score: scoreB }) },
    ],
  };
}
