import { GameSortField, GameStatus, SortDirection } from "@/graphql/enums.generated";
import type { GameFilterInput } from "@/graphql/inputs.generated";
import {
  FeedStatusChoices,
  isKnownSport,
  type StatusChoice,
  StatusesByChoice,
} from "@/lib/constants";
import {
  milesToMeters,
  parseLocationParams,
  parseRadiusParam,
} from "@/lib/location-detection";
import type { GameSortParams } from "@/lib/types/game";

export interface DiscoverSearch {
  initialFilters: GameFilterInput;
  statusChoice: StatusChoice | null;
  initialSort: GameSortParams;
  locationName: string | null;
  hasLocation: boolean;
  distanceMiles: number;
}

function daysFromNow(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function daysFor(statusChoice: StatusChoice | null, isNearby: boolean): GameFilterInput {
  switch (statusChoice) {
    case GameStatus.IN_PROGRESS:
      return {};
    case GameStatus.COMPLETE:
      return { startAfter: daysFromNow(-30) };
    default:
      return { startAfter: daysFromNow(-7), startBefore: isNearby ? undefined : daysFromNow(30) };
  }
}

export function discoverSearchOf(
  queryParams: Record<string, string | string[] | undefined>,
): DiscoverSearch {
  const location = parseLocationParams(queryParams);
  const distanceMiles = parseRadiusParam(queryParams.radius);
  const statusChoice =
    FeedStatusChoices.find((choice) => choice === queryParams.gameStatus) ?? null;

  return {
    initialFilters: {
      ...daysFor(statusChoice, location !== null),
      sportType: isKnownSport(queryParams.sportType) ? queryParams.sportType : undefined,
      gameStatuses: statusChoice ? StatusesByChoice[statusChoice] : undefined,
      nearLocation: location
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
            radiusMeters: milesToMeters(distanceMiles),
          }
        : undefined,
    },
    statusChoice,
    initialSort: location
      ? { field: GameSortField.DISTANCE, direction: SortDirection.ASC }
      : { field: GameSortField.START_DATE, direction: SortDirection.DESC },
    locationName: location?.locationName ?? null,
    hasLocation: location !== null,
    distanceMiles,
  };
}
