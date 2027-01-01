import { GameStatus } from "@/graphql/enums.generated";
import { readFor } from "@/lib/graphql/read-for";
import { GroupGamesOfDayDocument } from "./group-games-of-day.generated";

interface GroupDay {
  groupId: string;
  day: string;
  timezone: string;
}

export function loadGroupGamesOfDay({ groupId, day, timezone }: GroupDay) {
  const startOf = (date: Temporal.PlainDate) => date.toZonedDateTime(timezone).toInstant();
  const date = Temporal.PlainDate.from(day);
  const filter = {
    startAfter: startOf(date).toString(),
    startBefore: startOf(date.add({ days: 1 })).subtract({ milliseconds: 1 }).toString(),
    statuses: Object.values(GameStatus).filter((status) => status !== GameStatus.CANCELLED),
  };
  return readFor("person", GroupGamesOfDayDocument, { groupId, filter }, ({ group }) => group?.games);
}
