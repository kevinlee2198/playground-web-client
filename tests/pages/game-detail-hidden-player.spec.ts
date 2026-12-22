import { test, expect, withMeGuardMap } from "../fixtures/test-fixtures";
import { buildConnection } from "../fixtures/mock-data/connection";
import {
  mockGame,
  mockLoggedGame,
  mockParticipant,
} from "../fixtures/mock-data/games";

const alice = {
  __typename: "User",
  id: "user-alice",
  displayName: "Alice Example",
  username: "alice",
  profilePicture: null,
};

const bob = {
  __typename: "User",
  id: "user-bob",
  displayName: "Bob Example",
  username: "bob",
  profilePicture: null,
};

const carol = {
  __typename: "User",
  id: "user-carol",
  displayName: "Carol Hidden",
  username: "carol",
  profilePicture: null,
};

const hidden = { __typename: "HiddenUser" };

const STAT_FIELDS = [
  "points",
  "assists",
  "totalRebounds",
  "offensiveRebounds",
  "defensiveRebounds",
  "steals",
  "blocks",
  "turnovers",
  "personalFouls",
  "fieldGoalsMade",
  "fieldGoalsAttempted",
  "fieldGoalPercentage",
  "threePointersMade",
  "threePointersAttempted",
  "threePointerPercentage",
  "twoPointersMade",
  "twoPointersAttempted",
  "twoPointerPercentage",
  "freeThrowsMade",
  "freeThrowsAttempted",
  "freeThrowPercentage",
  "aces",
  "doubleFaults",
  "firstServesIn",
  "firstServeAttempts",
  "firstServePointsWon",
  "firstServePointsPlayed",
  "secondServePointsWon",
  "secondServePointsPlayed",
  "breakPointsConverted",
  "breakPointsFaced",
  "returnPointsWon",
  "returnPointsPlayed",
  "winners",
  "unforcedErrors",
  "totalPointsWon",
] as const;

const nulls = Object.fromEntries(STAT_FIELDS.map((field) => [field, null]));

function statsNode(
  id: string,
  user: typeof alice | typeof hidden,
  extra: Partial<Record<(typeof STAT_FIELDS)[number], number>>,
) {
  return { id, user, ...nulls, ...extra };
}

test("team game: a hidden member shows as Hidden player and their stat row is left out", async ({
  authenticatedPage,
  next,
}) => {
  const game = mockGame({
    id: "game-hidden-team",
    gameStatus: "COMPLETE",
    participants: buildConnection([
      mockParticipant({ id: "team-home", name: "Home", roster: [alice, hidden] }),
      mockParticipant({ id: "team-away", name: "Away", roster: [bob] }),
    ]),
  });
  next.onFetch(
    withMeGuardMap({
      game: { data: { game } },
      basketballStats: {
        data: {
          basketballStats: {
            edges: [alice, bob, carol, hidden].map((user, i) => ({
              node: statsNode(String(i + 1), user, { points: 10 + i }),
            })),
          },
        },
      },
    }),
  );
  await authenticatedPage.goto("/en/game/game-hidden-team");

  await expect(authenticatedPage.getByText("Hidden player")).toBeVisible();
  await expect(
    authenticatedPage.getByRole("link", { name: "Hidden player" }),
  ).toHaveCount(0);
  await expect(authenticatedPage.getByText("2 members")).toHaveCount(2);
  await expect(authenticatedPage.locator("main table").first()).toContainText(
    "Alice Example",
  );
  await expect(authenticatedPage.locator("main")).not.toContainText(
    "Carol Hidden",
  );
});

test("singles game: a hidden side keeps its remove control and the stats show only User sides", async ({
  authenticatedPage,
  next,
}) => {
  const game = mockLoggedGame({
    id: "game-hidden-singles",
    participants: buildConnection([
      mockParticipant({
        __typename: "IndividualParticipant",
        id: "participant-alice",
        participant: alice,
        metadata: null,
      }),
      mockParticipant({
        __typename: "IndividualParticipant",
        id: "participant-hidden",
        participant: hidden,
        metadata: null,
      }),
    ]),
  });
  next.onFetch(
    withMeGuardMap({
      game: { data: { game } },
      tennisStats: {
        data: {
          tennisStats: {
            edges: [alice, carol].map((user, i) => ({
              node: statsNode(String(i + 1), user, { aces: 3 }),
            })),
          },
        },
      },
    }),
  );
  await authenticatedPage.goto("/en/game/game-hidden-singles");

  await expect(authenticatedPage.getByText("Hidden player").first()).toBeVisible();
  await expect(
    authenticatedPage.getByRole("button", { name: "Remove member Hidden player" }),
  ).toBeVisible();
  await expect(
    authenticatedPage.getByRole("link", { name: "Hidden player" }),
  ).toHaveCount(0);
  await expect(authenticatedPage.locator("main table").first()).toContainText(
    "Alice Example",
  );
  await expect(authenticatedPage.locator("main")).not.toContainText(
    "Carol Hidden",
  );
});
