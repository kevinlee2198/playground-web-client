import type { GroupGameOfDayFragment } from "@/features/game-page/reads/group-games-of-day.generated";
import { GameStatus, SportType } from "@/graphql/enums.generated";
import type { GroupPeopleQuery } from "@/features/game-page/reads/group-people.generated";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";

type GroupPeople = NonNullable<GroupPeopleQuery["group"]>["members"];

export function mockGroupPeople(
  people: { id: string; name: string | null; user?: { id: string; username: string } }[],
  endCursor: string | null = null,
): GroupPeople {
  return {
    edges: people.map(({ id, name, user = null }) => ({ node: { id, person: { name, user } } })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

export function mockGroupGamesOfDay(games: Partial<GroupGameOfDayFragment>[]) {
  return {
    edges: games.map((game, index) => ({
      node: {
        id: `game-of-day-${index + 1}`,
        startDate: "2026-12-30T03:00:00Z",
        localStart: "2026-12-29T19:00",
        startDay: null,
        timeZone: "America/Los_Angeles",
        gameStatus: GameStatus.COMPLETE,
        sportType: SportType.BASKETBALL,
        sides: [],
        ...game,
      },
    })),
  };
}

export const mockScoredSides: GroupGameOfDayFragment["sides"] = [
  { name: "Reds", athletes: [], score: { __typename: "PointsScore", points: 21 } },
  { name: "Blues", athletes: [], score: { __typename: "PointsScore", points: 18 } },
];

export const tuesdayHoops: GroupToAddToFragment = {
  id: "group-1",
  name: "Tuesday Hoops",
  timezone: "America/Los_Angeles",
  canUpdate: false,
};

export const sundayTennis: GroupToAddToFragment = {
  id: "group-2",
  name: "Sunday Tennis",
  timezone: "America/New_York",
  canUpdate: true,
};
