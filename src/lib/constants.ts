import {
  BasketballFormat,
  type ChatRoomRole,
  FootballFormat,
  GameStatus,
  MediaSource,
  PickleballFormat,
  SportType,
  TennisFormat,
  VolleyballFormat,
} from "@/graphql/enums.generated";

export enum FormMode {
  VIEW = "VIEW",
  CREATE = "CREATE",
  EDIT = "EDIT",
}

function isValueOf<T extends string>(
  values: Record<string, T>,
  value: unknown,
): value is T {
  return Object.values<unknown>(values).includes(value);
}

export function isGameStatus(value: unknown): value is GameStatus {
  return isValueOf(GameStatus, value);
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
} as const;
export type SportFormat = (typeof SportFormat)[keyof typeof SportFormat];

interface SportFormatSettings {
  participation: ParticipationType;
  maxTeamSize?: number;
  maxParticipants: number;
}

/**
 * Configuration for each sport format including participation type and limits.
 * maxTeamSize is only defined for team sports and includes bench users.
 * maxParticipants is the max number of teams (team sports) or individual users (individual sports).
 */
export const SportFormatConfig = {
  FIVE_ON_FIVE: {
    participation: ParticipationType.TEAM,
    maxTeamSize: 15,
    maxParticipants: 2,
  },
  THREE_ON_THREE: {
    participation: ParticipationType.TEAM,
    maxTeamSize: 6,
    maxParticipants: 2,
  },
  FLAG_FOOTBALL: {
    participation: ParticipationType.TEAM,
    maxTeamSize: 15,
    maxParticipants: 2,
  },
  AMERICAN_FOOTBALL: {
    participation: ParticipationType.TEAM,
    maxTeamSize: 53,
    maxParticipants: 2,
  },
  SINGLES: { participation: ParticipationType.INDIVIDUAL, maxParticipants: 2 },
  DOUBLES: {
    participation: ParticipationType.TEAM,
    maxTeamSize: 2,
    maxParticipants: 2,
  },
  INDOOR: {
    participation: ParticipationType.TEAM,
    maxParticipants: 2,
  },
  BEACH: {
    participation: ParticipationType.TEAM,
    maxTeamSize: 2,
    maxParticipants: 2,
  },
} as const satisfies Record<SportFormat, SportFormatSettings>;

interface SportTypeSettings {
  formats: readonly SportFormat[];
  icon: string;
  participation?: ParticipationType;
  maxTeamSize?: number;
  maxParticipants?: number;
  bgClass: string;
  fgClass: string;
  washClass: string;
}

export const SportTypeConfig = {
  BASEBALL: {
    formats: [],
    icon: "/sports/baseball.svg",
    participation: ParticipationType.TEAM,
    maxTeamSize: 25,
    maxParticipants: 2,
    bgClass: "bg-sport-baseball",
    fgClass: "text-sport-baseball-foreground",
    washClass: "bg-linear-150 from-sport-baseball from-0% to-card to-58%",
  },
  BASKETBALL: {
    formats: Object.values(BasketballFormat),
    icon: "/sports/basketball.svg",
    bgClass: "bg-sport-basketball",
    fgClass: "text-sport-basketball-foreground",
    washClass: "bg-linear-150 from-sport-basketball from-0% to-card to-58%",
  },
  FOOTBALL: {
    formats: Object.values(FootballFormat),
    icon: "/sports/football.svg",
    bgClass: "bg-sport-football",
    fgClass: "text-sport-football-foreground",
    washClass: "bg-linear-150 from-sport-football from-0% to-card to-58%",
  },
  TENNIS: {
    formats: Object.values(TennisFormat),
    icon: "/sports/tennis.svg",
    bgClass: "bg-sport-tennis",
    fgClass: "text-sport-tennis-foreground",
    washClass: "bg-linear-150 from-sport-tennis from-0% to-card to-58%",
  },
  PICKLEBALL: {
    formats: Object.values(PickleballFormat),
    icon: "/sports/pickleball.svg",
    bgClass: "bg-sport-pickleball",
    fgClass: "text-sport-pickleball-foreground",
    washClass: "bg-linear-150 from-sport-pickleball from-0% to-card to-58%",
  },
  VOLLEYBALL: {
    formats: Object.values(VolleyballFormat),
    icon: "/sports/volleyball.svg",
    bgClass: "bg-sport-volleyball",
    fgClass: "text-sport-volleyball-foreground",
    washClass: "bg-linear-150 from-sport-volleyball from-0% to-card to-58%",
  },
} as const satisfies Record<SportType, SportTypeSettings>;

function knownSportSettings(sport: SportType): SportTypeSettings | null {
  return isKnownSport(sport) ? SportTypeConfig[sport] : null;
}

export function getFormats(sport: SportType): readonly SportFormat[] {
  return SportTypeConfig[sport].formats;
}

export function getSportIconPath(sport: SportType) {
  return SportTypeConfig[sport].icon;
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

export function getParticipationType(sportFormat: SportFormat) {
  return SportFormatConfig[sportFormat].participation;
}

export function getMaxTeamSize(sportFormat: SportFormat): number | undefined {
  const config = SportFormatConfig[sportFormat];
  return "maxTeamSize" in config ? config.maxTeamSize : undefined;
}

export function getMaxParticipants(sportFormat: SportFormat): number {
  return SportFormatConfig[sportFormat].maxParticipants;
}

export const CHAT_MESSAGE_MAX_LENGTH = 5000;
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
    | { __typename: "VolleyballGameMetadata"; volleyballFormat: string },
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
