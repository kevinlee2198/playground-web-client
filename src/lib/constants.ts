import {
  BasketballFormat,
  type ChatRoomRole,
  FootballFormat,
  GameStatus,
  MediaSource,
  PickleballFormat,
  SoccerFormat,
  SportType,
  TennisFormat,
  VolleyballFormat,
} from "@/graphql/enums.generated";

function isValueOf<T extends string>(
  values: Record<string, T>,
  value: unknown,
): value is T {
  return Object.values<unknown>(values).includes(value);
}

export const StatusChoices = Object.values(GameStatus).filter(
  (status) => status !== GameStatus.FINALIZED && status !== GameStatus.FORFEITED,
);
export type StatusChoice = (typeof StatusChoices)[number];

export const FeedStatusChoices = [
  GameStatus.SCHEDULED,
  GameStatus.IN_PROGRESS,
  GameStatus.COMPLETE,
] as const;

export const StatusesByChoice: Record<StatusChoice, GameStatus[]> = {
  SCHEDULED: [GameStatus.SCHEDULED],
  IN_PROGRESS: [GameStatus.IN_PROGRESS],
  COMPLETE: [GameStatus.COMPLETE, GameStatus.FINALIZED, GameStatus.FORFEITED],
  CANCELLED: [GameStatus.CANCELLED],
};

export function hasResult(status: GameStatus): boolean {
  return status === GameStatus.COMPLETE || status === GameStatus.FINALIZED;
}

export function isKnownSport(value: unknown): value is SportType {
  return isValueOf(SportType, value);
}

export enum ParticipationType {
  TEAM = "TEAM",
  INDIVIDUAL = "INDIVIDUAL",
}

export const SportFormat = {
  ...BasketballFormat,
  ...FootballFormat,
  ...TennisFormat,
  ...PickleballFormat,
  ...VolleyballFormat,
  ...SoccerFormat,
} as const;
export type SportFormat = (typeof SportFormat)[keyof typeof SportFormat];

interface SportFormatSettings {
  participation: ParticipationType;
  maxParticipants: number;
}

/**
 * Configuration for each sport format including participation type and limits.
 * maxParticipants is the max number of teams (team sports) or individual users (individual sports).
 */
export const SportFormatConfig = {
  FIVE_ON_FIVE: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  THREE_ON_THREE: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  FLAG_FOOTBALL: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  AMERICAN_FOOTBALL: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  SINGLES: { participation: ParticipationType.INDIVIDUAL, maxParticipants: 2 },
  DOUBLES: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  INDOOR: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  BEACH: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  SEVEN_ON_SEVEN: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  ELEVEN_ON_ELEVEN: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
} as const satisfies Record<SportFormat, SportFormatSettings>;

export type SportScoreSettings =
  | { kind: "points" }
  | { kind: "sets"; unit: "set" | "game" }
  | { kind: "tennis"; unit: "set" };

interface SportTypeSettings {
  formats: readonly SportFormat[];
  participation?: ParticipationType;
  maxParticipants?: number;
  bgClass: string;
  fgClass: string;
  washClass: string;
  score: SportScoreSettings;
}

export const SportTypeConfig = {
  BASEBALL: {
    formats: [],
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
    bgClass: "bg-sport-baseball",
    fgClass: "text-sport-baseball-foreground",
    washClass: "bg-linear-150 from-sport-baseball from-0% to-card to-58%",
    score: { kind: "points" },
  },
  BASKETBALL: {
    formats: Object.values(BasketballFormat),
    bgClass: "bg-sport-basketball",
    fgClass: "text-sport-basketball-foreground",
    washClass: "bg-linear-150 from-sport-basketball from-0% to-card to-58%",
    score: { kind: "points" },
  },
  FOOTBALL: {
    formats: Object.values(FootballFormat),
    bgClass: "bg-sport-football",
    fgClass: "text-sport-football-foreground",
    washClass: "bg-linear-150 from-sport-football from-0% to-card to-58%",
    score: { kind: "points" },
  },
  TENNIS: {
    formats: Object.values(TennisFormat),
    bgClass: "bg-sport-tennis",
    fgClass: "text-sport-tennis-foreground",
    washClass: "bg-linear-150 from-sport-tennis from-0% to-card to-58%",
    score: { kind: "tennis", unit: "set" },
  },
  PICKLEBALL: {
    formats: Object.values(PickleballFormat),
    bgClass: "bg-sport-pickleball",
    fgClass: "text-sport-pickleball-foreground",
    washClass: "bg-linear-150 from-sport-pickleball from-0% to-card to-58%",
    score: { kind: "sets", unit: "game" },
  },
  VOLLEYBALL: {
    formats: Object.values(VolleyballFormat),
    bgClass: "bg-sport-volleyball",
    fgClass: "text-sport-volleyball-foreground",
    washClass: "bg-linear-150 from-sport-volleyball from-0% to-card to-58%",
    score: { kind: "sets", unit: "set" },
  },
  SOCCER: {
    formats: Object.values(SoccerFormat),
    bgClass: "bg-sport-soccer",
    fgClass: "text-sport-soccer-foreground",
    washClass: "bg-linear-150 from-sport-soccer from-0% to-card to-58%",
    score: { kind: "points" },
  },
} as const satisfies Record<SportType, SportTypeSettings>;

function knownSportSettings(sport: SportType): SportTypeSettings | null {
  return isKnownSport(sport) ? SportTypeConfig[sport] : null;
}

export function getFormats(sport: SportType): readonly SportFormat[] {
  return SportTypeConfig[sport].formats;
}

export function getSetUnit(sport: SportType): "set" | "game" {
  const score = knownSportSettings(sport)?.score;
  return score && score.kind !== "points" ? score.unit : "set";
}

export function getSportBgClass(sport: SportType): string {
  return knownSportSettings(sport)?.bgClass ?? "bg-card";
}

export function getSportFgClass(sport: SportType): string {
  return knownSportSettings(sport)?.fgClass ?? "text-foreground";
}

export function getSportWashClass(sport: SportType): string {
  return knownSportSettings(sport)?.washClass ?? "bg-card";
}

export const CHAT_MESSAGE_MAX_LENGTH = 5000;
export const CHAT_ROOM_NAME_MAX_LENGTH = 100;
export const BIOGRAPHY_MAX_LENGTH = 6000;

export const ChatRoomRoleBadgeVariant = {
  OWNER: "default",
  ADMIN: "secondary",
  MEMBER: "outline",
} as const satisfies Record<ChatRoomRole, "default" | "secondary" | "outline">;

export const GameStatusBadgeVariant = {
  SCHEDULED: "secondary",
  IN_PROGRESS: "default",
  COMPLETE: "outline",
  FINALIZED: "outline",
  CANCELLED: "destructive",
  FORFEITED: "outline",
} as const satisfies Record<
  GameStatus,
  "default" | "secondary" | "outline" | "destructive"
>;

const MediaSiteName = {
  UPLOAD: null,
  YOUTUBE: "YouTube",
  TWITCH: "Twitch",
  HUDL: "Hudl",
  VIMEO: "Vimeo",
  TIKTOK: "TikTok",
  INSTAGRAM: "Instagram",
  CUSTOM_URL: null,
} as const satisfies Record<MediaSource, string | null>;

export function getMediaSiteName(source: MediaSource): string | null {
  return isValueOf(MediaSource, source) ? MediaSiteName[source] : null;
}

function knownFormat(value: string): SportFormat | null {
  return isValueOf(SportFormat, value) ? value : null;
}

/**
 * Extract the SportFormat value from a GameMetadata union member.
 * Due to GraphQL field conflict resolution, each metadata type uses
 * an aliased format field (basketballFormat, tennisFormat, etc.).
 */
export function getFormatFromMetadata(
  metadata:
    | { __typename: "BaseballGameMetadata" }
    | { __typename: "BasketballGameMetadata"; basketballFormat: string }
    | { __typename: "TennisGameMetadata"; tennisFormat: string }
    | { __typename: "FootballGameMetadata"; footballFormat: string }
    | { __typename: "PickleballGameMetadata"; pickleballFormat: string }
    | { __typename: "VolleyballGameMetadata"; volleyballFormat: string }
    | { __typename: "SoccerGameMetadata"; soccerFormat: string },
): SportFormat | null {
  switch (metadata.__typename) {
    case "BasketballGameMetadata":
      return knownFormat(metadata.basketballFormat);
    case "TennisGameMetadata":
      return knownFormat(metadata.tennisFormat);
    case "FootballGameMetadata":
      return knownFormat(metadata.footballFormat);
    case "PickleballGameMetadata":
      return knownFormat(metadata.pickleballFormat);
    case "VolleyballGameMetadata":
      return knownFormat(metadata.volleyballFormat);
    case "SoccerGameMetadata":
      return knownFormat(metadata.soccerFormat);
    default:
      return null;
  }
}

export function getSportParticipationType(
  sportType: SportType,
  format: SportFormat | null,
): ParticipationType {
  if (format != null) return SportFormatConfig[format].participation;
  return knownSportSettings(sportType)?.participation ?? ParticipationType.TEAM;
}

export function getSportMaxParticipants(
  sportType: SportType,
  format: SportFormat | null,
): number {
  if (format != null) return SportFormatConfig[format].maxParticipants;
  return knownSportSettings(sportType)?.maxParticipants ?? 2;
}
