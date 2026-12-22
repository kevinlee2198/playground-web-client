import type { SportType } from "@/graphql/enums.generated";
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
import { tennisStatsDefinition } from "./tennis";
import type { TennisStatsRowFragment } from "./tennis.generated";
import { volleyballStatsDefinition } from "./volleyball";
import type { VolleyballStatsRowFragment } from "./volleyball.generated";
import type { StatsDefinition } from "./definition";
import type { UserStatsRow } from "@/lib/types/stats/base";

interface StatsRowFragments {
  BASKETBALL: BasketballStatsRowFragment;
  PICKLEBALL: PickleballStatsRowFragment;
  TENNIS: TennisStatsRowFragment;
  VOLLEYBALL: VolleyballStatsRowFragment;
  BASEBALL_BATTING: BaseballBattingStatsRowFragment;
  BASEBALL_PITCHING: BaseballPitchingStatsRowFragment;
  BASEBALL_FIELDING: BaseballFieldingStatsRowFragment;
  FOOTBALL_OFFENSIVE: FootballOffensiveStatsRowFragment;
  FOOTBALL_DEFENSIVE: FootballDefensiveStatsRowFragment;
  FOOTBALL_SPECIAL_TEAMS: FootballSpecialTeamsStatsRowFragment;
}

export type StatCategoryKey = keyof StatsRowFragments;

export type StatsFragment<K extends StatCategoryKey> = StatsRowFragments[K];

export type StatsRows<K extends StatCategoryKey> = UserStatsRow<StatsFragment<K>>[];

export type GameStatsSnapshot = {
  [K in StatCategoryKey]?: StatsRows<K> | null;
};

type SectionKey =
  | "game.stats.baseball.sections.batting"
  | "game.stats.baseball.sections.pitching"
  | "game.stats.baseball.sections.fielding"
  | "game.stats.football.sections.offensive"
  | "game.stats.football.sections.defensive"
  | "game.stats.football.sections.specialTeams";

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
  BASEBALL_BATTING: {
    definition: baseballBattingStatsDefinition,
    typeName: "BaseballBattingStats",
    sectionKey: "game.stats.baseball.sections.batting",
  },
  BASEBALL_PITCHING: {
    definition: baseballPitchingStatsDefinition,
    typeName: "BaseballPitchingStats",
    sectionKey: "game.stats.baseball.sections.pitching",
  },
  BASEBALL_FIELDING: {
    definition: baseballFieldingStatsDefinition,
    typeName: "BaseballFieldingStats",
    sectionKey: "game.stats.baseball.sections.fielding",
  },
  FOOTBALL_OFFENSIVE: {
    definition: footballOffensiveStatsDefinition,
    typeName: "FootballOffensiveStats",
    sectionKey: "game.stats.football.sections.offensive",
  },
  FOOTBALL_DEFENSIVE: {
    definition: footballDefensiveStatsDefinition,
    typeName: "FootballDefensiveStats",
    sectionKey: "game.stats.football.sections.defensive",
  },
  FOOTBALL_SPECIAL_TEAMS: {
    definition: footballSpecialTeamsStatsDefinition,
    typeName: "FootballSpecialTeamsStats",
    sectionKey: "game.stats.football.sections.specialTeams",
  },
};

export const SPORT_CATEGORIES = {
  BASKETBALL: ["BASKETBALL"],
  PICKLEBALL: ["PICKLEBALL"],
  TENNIS: ["TENNIS"],
  VOLLEYBALL: ["VOLLEYBALL"],
  BASEBALL: ["BASEBALL_BATTING", "BASEBALL_PITCHING", "BASEBALL_FIELDING"],
  FOOTBALL: ["FOOTBALL_OFFENSIVE", "FOOTBALL_DEFENSIVE", "FOOTBALL_SPECIAL_TEAMS"],
} as const satisfies Record<SportType, readonly StatCategoryKey[]>;
