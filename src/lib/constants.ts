export enum FormMode {
  VIEW = "VIEW",
  CREATE = "CREATE",
  EDIT = "EDIT",
}

export enum UnitPreference {
  METRIC = "METRIC",
  IMPERIAL = "IMPERIAL",
}

export enum SortDirection {
  ASC = "ASC",
  DESC = "DESC",
}

export enum GameStatus {
  SCHEDULED = "SCHEDULED",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETE = "COMPLETE",
  FINALIZED = "FINALIZED",
  CANCELLED = "CANCELLED",
  FORFEITED = "FORFEITED",
}

export function isGameStatus(value: unknown): value is GameStatus {
  return (
    typeof value === "string" &&
    Object.values(GameStatus).includes(value as GameStatus)
  );
}

export enum ParticipationType {
  TEAM = "TEAM",
  INDIVIDUAL = "INDIVIDUAL",
}

export enum SportFormat {
  FIVE_ON_FIVE = "FIVE_ON_FIVE",
  THREE_ON_THREE = "THREE_ON_THREE",
  FLAG_FOOTBALL = "FLAG_FOOTBALL",
  AMERICAN_FOOTBALL = "AMERICAN_FOOTBALL",
  SINGLES = "SINGLES",
  DOUBLES = "DOUBLES",
  INDOOR = "INDOOR",
  BEACH = "BEACH",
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
} as const;

export enum SportType {
  BASEBALL = "BASEBALL",
  BASKETBALL = "BASKETBALL",
  FOOTBALL = "FOOTBALL",
  TENNIS = "TENNIS",
  PICKLEBALL = "PICKLEBALL",
  VOLLEYBALL = "VOLLEYBALL",
}

export enum PickleballScoringType {
  SIDE_OUT = "SIDE_OUT",
  RALLY = "RALLY",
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
    formats: [SportFormat.FIVE_ON_FIVE, SportFormat.THREE_ON_THREE],
    icon: "/sports/basketball.svg",
    bgClass: "bg-sport-basketball",
    fgClass: "text-sport-basketball-foreground",
    washClass: "bg-linear-150 from-sport-basketball from-0% to-card to-58%",
  },
  FOOTBALL: {
    formats: [SportFormat.FLAG_FOOTBALL, SportFormat.AMERICAN_FOOTBALL],
    icon: "/sports/football.svg",
    bgClass: "bg-sport-football",
    fgClass: "text-sport-football-foreground",
    washClass: "bg-linear-150 from-sport-football from-0% to-card to-58%",
  },
  TENNIS: {
    formats: [SportFormat.SINGLES, SportFormat.DOUBLES],
    icon: "/sports/tennis.svg",
    bgClass: "bg-sport-tennis",
    fgClass: "text-sport-tennis-foreground",
    washClass: "bg-linear-150 from-sport-tennis from-0% to-card to-58%",
  },
  PICKLEBALL: {
    formats: [SportFormat.SINGLES, SportFormat.DOUBLES],
    icon: "/sports/pickleball.svg",
    bgClass: "bg-sport-pickleball",
    fgClass: "text-sport-pickleball-foreground",
    washClass: "bg-linear-150 from-sport-pickleball from-0% to-card to-58%",
  },
  VOLLEYBALL: {
    formats: [SportFormat.INDOOR, SportFormat.BEACH],
    icon: "/sports/volleyball.svg",
    bgClass: "bg-sport-volleyball",
    fgClass: "text-sport-volleyball-foreground",
    washClass: "bg-linear-150 from-sport-volleyball from-0% to-card to-58%",
  },
} as const;

export function getFormats(sport: SportType) {
  return SportTypeConfig[sport].formats;
}

export function getSportIconPath(sport: SportType) {
  return SportTypeConfig[sport].icon;
}

export function getSportBgClass(sport: SportType): string {
  return SportTypeConfig[sport].bgClass;
}

export function getSportFgClass(sport: SportType): string {
  return SportTypeConfig[sport].fgClass;
}

export function getSportWashClass(sport: SportType): string {
  return SportTypeConfig[sport].washClass;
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

export enum GameSortField {
  START_DATE = "START_DATE",
  GAME_STATUS = "GAME_STATUS",
  DISTANCE = "DISTANCE",
}

export enum GameRole {
  OWNER = "OWNER",
  EDITOR = "EDITOR",
}

export enum GameVisibility {
  PUBLIC = "PUBLIC",
  PROTECTED = "PROTECTED",
  PRIVATE = "PRIVATE",
}

export enum GameOrigin {
  PLANNED = "PLANNED",
  LOGGED = "LOGGED",
}

export enum StatEntryMode {
  OPEN = "OPEN",
  SELF_REPORT = "SELF_REPORT",
  MANAGER_ONLY = "MANAGER_ONLY",
}

export enum GameInvitationStatus {
  PENDING = "PENDING",
  ACCEPTED = "ACCEPTED",
  CANCELLED = "CANCELLED",
}

export enum ChatRoomRole {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MEMBER = "MEMBER",
}

export const CHAT_MESSAGE_MAX_LENGTH = 5000;

export const ChatRoomRoleBadgeVariant = {
  OWNER: "default",
  ADMIN: "secondary",
  MEMBER: "outline",
} as const;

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

export const GameStatusLabelKey = {
  [GameStatus.IN_PROGRESS]: "game.status.live",
  [GameStatus.SCHEDULED]: "game.status.upcoming",
  [GameStatus.COMPLETE]: "game.status.final",
  [GameStatus.FINALIZED]: "game.status.finalized",
  [GameStatus.CANCELLED]: "game.status.cancelled",
  [GameStatus.FORFEITED]: "game.status.forfeited",
} as const satisfies Record<GameStatus, string>;

export const GameStatusAriaLabelKey = {
  [GameStatus.IN_PROGRESS]: "game.status.ariaLabel.live",
  [GameStatus.SCHEDULED]: "game.status.ariaLabel.upcoming",
  [GameStatus.COMPLETE]: "game.status.ariaLabel.final",
  [GameStatus.FINALIZED]: "game.status.ariaLabel.finalized",
  [GameStatus.CANCELLED]: "game.status.ariaLabel.cancelled",
  [GameStatus.FORFEITED]: "game.status.ariaLabel.forfeited",
} as const satisfies Record<GameStatus, string>;

export const GameStatusNameKey = {
  SCHEDULED: "scheduled",
  IN_PROGRESS: "inProgress",
  COMPLETE: "complete",
  FINALIZED: "finalized",
  CANCELLED: "cancelled",
  FORFEITED: "forfeited",
} as const satisfies Record<GameStatus, string>;

export const GameVisibilityLabelKey = {
  PUBLIC: "game.visibility.public",
  PROTECTED: "game.visibility.protected",
  PRIVATE: "game.visibility.private",
} as const satisfies Record<GameVisibility, string>;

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
    case "BaseballGameMetadata":
      return null;
    case "BasketballGameMetadata":
      return metadata.basketballFormat as SportFormat;
    case "TennisGameMetadata":
      return metadata.tennisFormat as SportFormat;
    case "FootballGameMetadata":
      return metadata.footballFormat as SportFormat;
    case "PickleballGameMetadata":
      return metadata.pickleballFormat as SportFormat;
    case "VolleyballGameMetadata":
      return metadata.volleyballFormat as SportFormat;
  }
}

export function getSportParticipationType(
  sportType: SportType,
  format: SportFormat | null,
): ParticipationType {
  if (format != null) return SportFormatConfig[format].participation;
  const config = SportTypeConfig[sportType];
  return "participation" in config ? config.participation : ParticipationType.TEAM;
}

export function getSportMaxParticipants(
  sportType: SportType,
  format: SportFormat | null,
): number {
  if (format != null) return SportFormatConfig[format].maxParticipants;
  const config = SportTypeConfig[sportType];
  return "maxParticipants" in config ? config.maxParticipants : 2;
}
