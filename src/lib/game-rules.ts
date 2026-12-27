import { PickleballScoringType, type SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { GameMetadataInput } from "@/graphql/inputs.generated";
import { isKnownSport } from "@/lib/constants";

export interface GameRules {
  bestOf: number | null;
  pointsPerGame: number | null;
  pointsPerSet: number | null;
  pointsPerFinalSet: number | null;
  scoringType: PickleballScoringType | null;
  winByTwo: boolean | null;
  tiebreakFinalSet: boolean | null;
  periods: number | null;
  minutesPerPeriod: number | null;
  innings: number | null;
}

export type SportRule = { name: keyof GameRules } & (
  | { kind: "choice"; choices: readonly (number | PickleballScoringType)[] }
  | { kind: "number"; max: number }
  | { kind: "switch" }
);

const SPORT_RULES = {
  BASEBALL: [{ name: "innings", kind: "number", max: 99 }],
  BASKETBALL: [{ name: "periods", kind: "number", max: 99 }],
  FOOTBALL: [{ name: "periods", kind: "number", max: 99 }],
  TENNIS: [
    { name: "bestOf", kind: "choice", choices: [3, 5] },
    { name: "tiebreakFinalSet", kind: "switch" },
  ],
  PICKLEBALL: [
    { name: "bestOf", kind: "choice", choices: [1, 3, 5] },
    { name: "pointsPerGame", kind: "choice", choices: [11, 15, 21] },
    {
      name: "scoringType",
      kind: "choice",
      choices: [PickleballScoringType.RALLY, PickleballScoringType.SIDE_OUT],
    },
    { name: "winByTwo", kind: "switch" },
  ],
  VOLLEYBALL: [
    { name: "bestOf", kind: "choice", choices: [3, 5] },
    { name: "pointsPerSet", kind: "number", max: 99 },
    { name: "pointsPerFinalSet", kind: "number", max: 99 },
    { name: "winByTwo", kind: "switch" },
  ],
  SOCCER: [
    { name: "periods", kind: "number", max: 99 },
    { name: "minutesPerPeriod", kind: "number", max: 99 },
  ],
} as const satisfies {
  [Sport in SportType]: readonly (SportRule & {
    name: keyof NonNullable<GameMetadataInput[Lowercase<Sport>]>;
  })[];
};

type RulesOf<Sport extends SportType> = Pick<
  GameRules,
  (typeof SPORT_RULES)[Sport][number]["name"]
>;

export function getRules(sport: SportType): readonly SportRule[] {
  return isKnownSport(sport) ? SPORT_RULES[sport] : [];
}

export function rulesOf(metadata: GameMetadataFragment): Partial<GameRules> {
  switch (metadata.__typename) {
    case "BaseballGameMetadata":
      return { innings: metadata.innings } satisfies RulesOf<"BASEBALL">;
    case "BasketballGameMetadata":
      return { periods: metadata.periods } satisfies RulesOf<"BASKETBALL">;
    case "FootballGameMetadata":
      return { periods: metadata.periods } satisfies RulesOf<"FOOTBALL">;
    case "TennisGameMetadata":
      return {
        bestOf: metadata.tennisBestOf,
        tiebreakFinalSet: metadata.tiebreakFinalSet,
      } satisfies RulesOf<"TENNIS">;
    case "PickleballGameMetadata":
      return {
        bestOf: metadata.pickleballBestOf,
        pointsPerGame: metadata.pointsPerGame,
        scoringType: metadata.scoringType,
        winByTwo: metadata.winByTwo,
      } satisfies RulesOf<"PICKLEBALL">;
    case "VolleyballGameMetadata":
      return {
        bestOf: metadata.volleyballBestOf,
        pointsPerSet: metadata.pointsPerSet,
        pointsPerFinalSet: metadata.pointsPerFinalSet,
        winByTwo: metadata.winByTwo,
      } satisfies RulesOf<"VOLLEYBALL">;
    case "SoccerGameMetadata":
      return {
        periods: metadata.periods,
        minutesPerPeriod: metadata.minutesPerPeriod,
      } satisfies RulesOf<"SOCCER">;
    default:
      metadata satisfies never;
      return {};
  }
}
