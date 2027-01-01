import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GroupsToAddToDocument,
  type GroupToAddToFragment,
} from "@/features/game-page/reads/groups-to-add-to.generated";
import { GroupGamesOfDayDocument } from "@/features/game-page/reads/group-games-of-day.generated";
import { GroupPeopleDocument } from "@/features/game-page/reads/group-people.generated";
import { answer } from "./graphql-mock";
import { mockGroupGamesOfDay, mockGroupPeople } from "./mock-data/groups";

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
