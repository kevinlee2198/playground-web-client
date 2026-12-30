import type { SportType } from "@/graphql/enums.generated";
import { isKnownSport } from "@/lib/constants";
import {
  baseballBattingStatsDefinition,
  baseballFieldingStatsDefinition,
  baseballPitchingStatsDefinition,
} from "./baseball";
import type {
  BaseballBattingStatsRowFragment,
  BaseballFieldingStatsRowFragment,
  BaseballPitchingStatsRowFragment,
} from "./baseball.generated";
import { basketballStatsDefinition } from "./basketball";
import type { BasketballStatsRowFragment } from "./basketball.generated";
import {
  footballDefensiveStatsDefinition,
  footballOffensiveStatsDefinition,
  footballSpecialTeamsStatsDefinition,
} from "./football";
import type {
  FootballDefensiveStatsRowFragment,
  FootballOffensiveStatsRowFragment,
  FootballSpecialTeamsStatsRowFragment,
} from "./football.generated";
import { pickleballStatsDefinition } from "./pickleball";
import type { PickleballStatsRowFragment } from "./pickleball.generated";
import { soccerStatsDefinition } from "./soccer";
import type { SoccerStatsRowFragment } from "./soccer.generated";
import { tennisStatsDefinition } from "./tennis";
import type { TennisStatsRowFragment } from "./tennis.generated";
import { volleyballStatsDefinition } from "./volleyball";
import type { VolleyballStatsRowFragment } from "./volleyball.generated";
import type { StatsDefinition } from "./definition";

interface StatsRowFragments {
  BASKETBALL: BasketballStatsRowFragment;
  PICKLEBALL: PickleballStatsRowFragment;
  TENNIS: TennisStatsRowFragment;
  VOLLEYBALL: VolleyballStatsRowFragment;
  SOCCER: SoccerStatsRowFragment;
  BASEBALL_BATTING: BaseballBattingStatsRowFragment;
  BASEBALL_PITCHING: BaseballPitchingStatsRowFragment;
  BASEBALL_FIELDING: BaseballFieldingStatsRowFragment;
  FOOTBALL_OFFENSIVE: FootballOffensiveStatsRowFragment;
  FOOTBALL_DEFENSIVE: FootballDefensiveStatsRowFragment;
  FOOTBALL_SPECIAL_TEAMS: FootballSpecialTeamsStatsRowFragment;
}

export type StatCategoryKey = keyof StatsRowFragments;

export type StatsFragment<K extends StatCategoryKey> = StatsRowFragments[K];

export type StatsRows<K extends StatCategoryKey> = StatsFragment<K>[];

export type GameStatsSnapshot = {
  [K in StatCategoryKey]?: readonly StatsFragment<K>[] | null;
};

type SectionKey =
  | "stats.baseball.sections.batting"
  | "stats.baseball.sections.pitching"
  | "stats.baseball.sections.fielding"
  | "stats.football.sections.offensive"
  | "stats.football.sections.defensive"
  | "stats.football.sections.specialTeams";

interface StatCategory<K extends StatCategoryKey> {
  definition: StatsDefinition<StatsFragment<K>>;
  typeName: string;
  sectionKey: SectionKey | null;
}

export const STAT_CATEGORIES: {
  readonly [K in StatCategoryKey]: StatCategory<K>;
} = {
  BASKETBALL: {
    definition: basketballStatsDefinition,
    typeName: "BasketballStats",
    sectionKey: null,
  },
  PICKLEBALL: {
    definition: pickleballStatsDefinition,
    typeName: "PickleballStats",
    sectionKey: null,
  },
  TENNIS: {
    definition: tennisStatsDefinition,
    typeName: "TennisStats",
    sectionKey: null,
  },
  VOLLEYBALL: {
    definition: volleyballStatsDefinition,
    typeName: "VolleyballStats",
    sectionKey: null,
  },
  SOCCER: {
    definition: soccerStatsDefinition,
    typeName: "SoccerStats",
    sectionKey: null,
  },
  BASEBALL_BATTING: {
    definition: baseballBattingStatsDefinition,
    typeName: "BaseballBattingStats",
    sectionKey: "stats.baseball.sections.batting",
  },
  BASEBALL_PITCHING: {
    definition: baseballPitchingStatsDefinition,
    typeName: "BaseballPitchingStats",
    sectionKey: "stats.baseball.sections.pitching",
  },
  BASEBALL_FIELDING: {
    definition: baseballFieldingStatsDefinition,
    typeName: "BaseballFieldingStats",
    sectionKey: "stats.baseball.sections.fielding",
  },
  FOOTBALL_OFFENSIVE: {
    definition: footballOffensiveStatsDefinition,
    typeName: "FootballOffensiveStats",
    sectionKey: "stats.football.sections.offensive",
  },
  FOOTBALL_DEFENSIVE: {
    definition: footballDefensiveStatsDefinition,
    typeName: "FootballDefensiveStats",
    sectionKey: "stats.football.sections.defensive",
  },
  FOOTBALL_SPECIAL_TEAMS: {
    definition: footballSpecialTeamsStatsDefinition,
    typeName: "FootballSpecialTeamsStats",
    sectionKey: "stats.football.sections.specialTeams",
  },
};

export const SPORT_CATEGORIES = {
  BASKETBALL: ["BASKETBALL"],
  PICKLEBALL: ["PICKLEBALL"],
  TENNIS: ["TENNIS"],
  VOLLEYBALL: ["VOLLEYBALL"],
  BASEBALL: ["BASEBALL_BATTING", "BASEBALL_PITCHING", "BASEBALL_FIELDING"],
  FOOTBALL: ["FOOTBALL_OFFENSIVE", "FOOTBALL_DEFENSIVE", "FOOTBALL_SPECIAL_TEAMS"],
  SOCCER: ["SOCCER"],
} as const satisfies Record<SportType, readonly StatCategoryKey[]>;

const NO_CATEGORIES: readonly StatCategoryKey[] = [];

export function categoriesOf(sportType: SportType): readonly StatCategoryKey[] {
  return isKnownSport(sportType) ? SPORT_CATEGORIES[sportType] : NO_CATEGORIES;
}
