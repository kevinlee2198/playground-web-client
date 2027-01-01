import { GameSort, GameStatus } from "@/graphql/enums.generated";
import type { GroupGamesQueryVariables } from "./reads/group-games.generated";

export type GroupGameList = Omit<GroupGamesQueryVariables, "after">;

const MOST_AT_ONCE = 100;
const PLAYED = [GameStatus.COMPLETE, GameStatus.FINALIZED, GameStatus.FORFEITED];

export function groupGameLists({
  id: groupId,
  timezone,
}: {
  id: string;
  timezone: string;
}): Record<"underWay" | "dates" | "today" | "earlier", GroupGameList> {
  const today = Temporal.Now.zonedDateTimeISO(timezone).startOfDay().toInstant();
  const soonestFirst = { groupId, sort: GameSort.SCHEDULED_AT_ASC };
  const latestFirst = { groupId, sort: GameSort.SCHEDULED_AT_DESC };

  return {
    underWay: {
      ...soonestFirst,
      first: MOST_AT_ONCE,
      filter: { statuses: [GameStatus.IN_PROGRESS] },
    },
    dates: {
      ...soonestFirst,
      first: 20,
      filter: {
        startAfter: today.toString(),
        statuses: [GameStatus.SCHEDULED, GameStatus.CANCELLED],
      },
    },
    today: {
      ...latestFirst,
      first: MOST_AT_ONCE,
      filter: {
        startAfter: today.toString(),
        statuses: PLAYED,
      },
    },
    earlier: {
      ...latestFirst,
      first: 20,
      filter: {
        startBefore: today.subtract({ milliseconds: 1 }).toString(),
        statuses: [GameStatus.SCHEDULED, ...PLAYED],
      },
    },
  };
}
