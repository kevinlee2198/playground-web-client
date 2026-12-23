import type { Page } from "@playwright/test";
import type { GameUser_HiddenUser_Fragment } from "@/graphql/game.generated";
import { answerGamePage } from "../fixtures/game-answers";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockBasketballStatsRow, mockTennisStatsRow } from "../fixtures/mock-data/game-stats";
import {
  mockIndividual,
  mockLoggedGame,
  mockTeam,
  mockUserRef,
  type MockGame,
} from "../fixtures/mock-data/games";
import { test, expect } from "../fixtures/test-fixtures";

const alice = mockUserRef("user-alice", "Alice Example");
const bob = mockUserRef("user-bob", "Bob Example");
const carol = mockUserRef("user-carol", "Carol Hidden");
const hidden: GameUser_HiddenUser_Fragment = { __typename: "HiddenUser" };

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
      BASKETBALL: [alice, bob, carol, hidden].map((user, i) =>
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

test.describe("what the browser receives", () => {
  const HIDDEN_VALUES = ["hidden-row-id", "73519", "84627", "hidden-handle"];
  const hiddenWithHandle = { ...hidden, id: "hidden-handle" };
  const game: Partial<MockGame> = {
    id: "game-hidden-payload",
    gameStatus: "COMPLETE",
    participants: buildConnection([
      mockTeam({ id: "team-home", name: "Home", roster: [alice, hidden] }),
    ]),
  };
  const rows = [
    mockBasketballStatsRow({ id: "alice-row-id", user: alice, points: 10 }),
    mockBasketballStatsRow({
      id: "hidden-row-id",
      user: hiddenWithHandle,
      points: 73519,
      assists: 84627,
    }),
  ];

  function collectFlights(page: Page): Promise<string>[] {
    const bodies: Promise<string>[] = [];
    page.on("response", (response) => {
      if (new URL(response.url()).searchParams.has("_rsc")) {
        bodies.push(response.text().catch(() => ""));
      }
    });
    return bodies;
  }

  function expectNothingHidden(body: string) {
    for (const value of HIDDEN_VALUES) expect(body).not.toContain(value);
  }

  test("the page has no trace of a hidden player's row", async ({ authenticatedPage, next }) => {
    const flights = collectFlights(authenticatedPage);
    answerGamePage(next, game, { BASKETBALL: rows });

    const response = await authenticatedPage.goto("/en/game/game-hidden-payload");
    await expect(authenticatedPage.getByRole("rowheader", { name: "Alice Example" })).toBeVisible();

    const document = await response!.text();
    expect(document).toContain("alice-row-id");
    expectNothingHidden(document);
    for (const flight of await Promise.all(flights)) expectNothingHidden(flight);
    expectNothingHidden((await authenticatedPage.getByRole("grid").allTextContents()).join(" "));
  });

  test("nor does a later refresh of the page", async ({ authenticatedPage, next }) => {
    const flights = collectFlights(authenticatedPage);
    answerGamePage(next, game, { BASKETBALL: null });
    await authenticatedPage.goto("/en/game/game-hidden-payload");
    const retry = authenticatedPage.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();

    answerGamePage(next, game, { BASKETBALL: rows });
    await retry.click();
    await expect(authenticatedPage.getByRole("rowheader", { name: "Alice Example" })).toBeVisible();

    const bodies = await Promise.all(flights);
    expect(bodies.filter((body) => body.includes("alice-row-id"))).toHaveLength(1);
    for (const body of bodies) expectNothingHidden(body);
  });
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
      TENNIS: [alice, carol].map((user, i) =>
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
