import {
  GameStatus,
  GameVisibility,
  ParticipationType,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import { SportFormat } from "@/lib/constants";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { mockEnd, nothingAllowed, pointsScore } from "../../tests/fixtures/mock-data/games";
import { plannedGameFields } from "./planned-game-fields";
import { teamSides } from "./team-sides";

export function basketballGameDetail(overrides: Partial<GameDetailFragment> = {}): GameDetailFragment {
  const {
    gameStatus = GameStatus.IN_PROGRESS,
    sides = teamSides(pointsScore(45), pointsScore(38)),
  } = overrides;
  return {
    id: "1",
    description: null,
    startDate: "2026-03-10T19:00:00Z",
    sportType: SportType.BASKETBALL,
    metadata: {
      __typename: "BasketballGameMetadata",
      basketballFormat: SportFormat.FIVE_ON_FIVE,
      periods: 4,
    },
    gameStatus,
    ...nothingAllowed,
    visibility: GameVisibility.PUBLIC,
    statEntryMode: StatEntryMode.OPEN,
    place: null,
    court: null,
    participationType: ParticipationType.TEAM,
    sides,
    ...plannedGameFields,
    ...mockEnd({ gameStatus, sides }),
    ...overrides,
  };
}
