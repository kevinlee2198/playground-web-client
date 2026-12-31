import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  GroupsToAddToDocument,
  type GroupToAddToFragment,
} from "@/features/game-page/reads/groups-to-add-to.generated";
import { answer } from "./graphql-mock";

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
