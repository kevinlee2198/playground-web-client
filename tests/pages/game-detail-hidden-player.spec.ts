import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import type { HiddenUser } from "@/lib/types/game";
import { answerGamePage } from "../fixtures/game-answers";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockBasketballStatsRow, mockTennisStatsRow } from "../fixtures/mock-data/game-stats";
import {
  mockIndividual,
  mockLoggedGame,
  mockTeam,
  mockUserRef,
} from "../fixtures/mock-data/games";
import { test, expect } from "../fixtures/test-fixtures";

const alice = mockUserRef("user-alice", "Alice Example");
const bob = mockUserRef("user-bob", "Bob Example");
const carol = mockUserRef("user-carol", "Carol Hidden");
const hidden: HiddenUser = { __typename: "HiddenUser" };
const hiddenStatsUser = hidden as unknown as BasketballStatsRowFragment["user"];

test("team game: a hidden member shows as Hidden player and their stat row is left out", async ({
  authenticatedPage,
  next,
}) => {
  answerGamePage(
    next,
    {
      id: "game-hidden-team",
      gameStatus: "COMPLETE",
      participants: buildConnection([
        mockTeam({ id: "team-home", name: "Home", roster: [alice, hidden] }),
        mockTeam({ id: "team-away", name: "Away", roster: [bob] }),
      ]),
    },
    {
      basketballStats: [alice, bob, carol, hiddenStatsUser].map((user, i) =>
        mockBasketballStatsRow({ id: String(i + 1), user, points: 10 + i }),
      ),
    },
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
  answerGamePage(
    next,
    mockLoggedGame({
      id: "game-hidden-singles",
      participants: buildConnection([
        mockIndividual({
          id: "participant-alice",
          participant: alice,
          metadata: null,
        }),
        mockIndividual({
          id: "participant-hidden",
          participant: hidden,
          metadata: null,
        }),
      ]),
    }),
    {
      tennisStats: [alice, carol].map((user, i) =>
        mockTennisStatsRow({ id: String(i + 1), user, aces: 3 }),
      ),
    },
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
