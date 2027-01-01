import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GroupsToAddToDocument,
  type GroupToAddToFragment,
} from "@/features/game-page/reads/groups-to-add-to.generated";
import { GroupGamesOfDayDocument } from "@/features/game-page/reads/group-games-of-day.generated";
import { GroupPeopleDocument } from "@/features/game-page/reads/group-people.generated";
import type { GameCardFragment } from "@/features/game/game-card.generated";
import type { GroupDateFragment } from "@/features/group/group-date.generated";
import { GroupPageDocument } from "@/features/group/group-page.generated";
import { GroupDatesDocument } from "@/features/group/reads/group-dates.generated";
import { GroupGamesDocument } from "@/features/group/reads/group-games.generated";
import { WeeklyGamesDocument } from "@/features/group/reads/weekly-games.generated";
import type { WeeklyGameFragment } from "@/features/group/weekly-game/weekly-game.generated";
import type { ListedMember } from "@/features/membership/reads/load-members";
import { answer } from "./graphql-mock";
import { answerGroupMembers } from "./member-answers";
import { mockWeeklyGames } from "./mock-data/weekly-games";
import { mockMember } from "./mock-data/members";
import { mockGameList } from "./mock-data/game-cards";
import { mockGroup, mockGroupDates } from "./mock-data/group-page";
import { mockGroupGamesOfDay, mockGroupPeople } from "./mock-data/groups";

export function answerGroup(next: NextFixture, overrides: Parameters<typeof mockGroup>[0] = {}) {
  next.onFetch(answer(GroupPageDocument, () => ({ data: { group: mockGroup(overrides) } })));
}

export function answerGroupGames(
  next: NextFixture,
  {
    underWay = [],
    dates = () => [],
    results = [],
    weeklyGames = () => [],
    people = () => [mockMember()],
  }: {
    underWay?: GameCardFragment[];
    dates?: () => GroupDateFragment[];
    results?: GameCardFragment[];
    weeklyGames?: () => WeeklyGameFragment[];
    people?: () => ListedMember[];
  } = {},
) {
  answerGroupMembers(next, people);
  next.onFetch(
    answer(WeeklyGamesDocument, () => ({
      data: { group: { gameSeries: mockWeeklyGames(weeklyGames()) } },
    })),
  );
  next.onFetch(
    answer(GroupDatesDocument, () => ({ data: { group: { games: mockGroupDates(dates()) } } })),
  );
  next.onFetch(
    answer(GroupGamesDocument, ({ filter }) => {
      const earlier = filter.startBefore ? results : [];
      const games = filter.statuses?.includes("IN_PROGRESS") ? underWay : earlier;
      return { data: { group: { games: mockGameList(games) } } };
    }),
  );
}

export function answerPlayedInGroup(
  next: NextFixture,
  people: Parameters<typeof mockGroupPeople>[0],
  games: Parameters<typeof mockGroupGamesOfDay>[0] = [],
) {
  next.onFetch(
    answer(GroupPeopleDocument, ({ nameContains }) => {
      const found = people.filter(({ name }) => name?.includes(nameContains ?? ""));
      return { data: { group: { members: mockGroupPeople(found) } } };
    }),
  );
  next.onFetch(
    answer(GroupGamesOfDayDocument, () => ({
      data: { group: { games: mockGroupGamesOfDay(games) } },
    })),
  );
}

export function answerGroupsToAddTo(
  next: NextFixture,
  groups: GroupToAddToFragment[] = [],
  { optional = false } = {},
) {
  next.onFetch(
    answer(
      GroupsToAddToDocument,
      () => ({
        data: {
          myGroups: {
            edges: groups.map((group) => ({ node: { ...group, canAddGame: true } })),
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      }),
      { optional },
    ),
  );
}
