import type { Page } from "@playwright/test";
import { answerGamePage } from "../fixtures/game-answers";
import { mockBasketballStatsRow, mockTennisStatsRow } from "../fixtures/mock-data/game-stats";
import {
  mockAthletes,
  mockLoggedGame,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  type MockGame,
} from "../fixtures/mock-data/games";
import { test, expect } from "../fixtures/test-fixtures";

const alice = mockUserRef("user-alice", "Alice Example");
const carol = mockUserRef("user-carol", "Carol Hidden");

const [aliceAthlete, carolAthlete] = mockAthletes(alice, carol);
const hiddenAthlete = { id: carolAthlete.id, person: nameless };

const home = mockTeam({ id: "team-home", name: "Home", athletes: [aliceAthlete, hiddenAthlete] });

const HIDDEN_VALUES = [carol.displayName, "Carol", carol.username];

function expectNothingHidden(body: string) {
  const withoutAthleteId = body.replaceAll(carolAthlete.id, "");
  for (const value of [...HIDDEN_VALUES, carol.id]) expect(withoutAthleteId).not.toContain(value);
}

function collectFlights(page: Page): Promise<string>[] {
  const bodies: Promise<string>[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).searchParams.has("_rsc")) {
      bodies.push(response.text().catch(() => ""));
    }
  });
  return bodies;
}

test.describe("a team game with a member without a name", () => {
  const game: Partial<MockGame> = {
    id: "game-hidden-team",
    gameStatus: "COMPLETE",
    sides: [home],
  };
  const rows = [
    mockBasketballStatsRow({ id: "alice-row", athlete: { id: aliceAthlete.id }, points: 10 }),
    mockBasketballStatsRow({ id: "hidden-row", athlete: { id: hiddenAthlete.id }, points: 11 }),
  ];

  test("shows their stats as Athlete's, and has no trace of who it is", async ({
    authenticatedPage: page,
    next,
  }) => {
    const flights = collectFlights(page);
    answerGamePage(next, game, { BASKETBALL: rows });

    const response = await page.goto("/en/game/game-hidden-team");

    const grid = page.getByRole("grid", { name: "Home" });
    await expect(grid.getByRole("rowheader")).toHaveText([/Athlete/, /Alice Example/]);
    await expect(grid.getByRole("gridcell", { name: "Athlete, Points, 11" })).toHaveText("11");
    await expect(page.getByRole("link", { name: "Athlete" })).toHaveCount(0);
    await expect(page.getByText("2 members")).toHaveCount(2);
    const document = await response!.text();
    expect(document).toContain("hidden-row");
    expectNothingHidden(document);
    for (const flight of await Promise.all(flights)) expectNothingHidden(flight);
    expectNothingHidden(await page.content());
  });

  test("nor has a later refresh of the page", async ({ authenticatedPage: page, next }) => {
    const flights = collectFlights(page);
    answerGamePage(next, game, null);
    await page.goto("/en/game/game-hidden-team");
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();

    answerGamePage(next, game, { BASKETBALL: rows });
    await retry.click();
    await expect(page.getByRole("rowheader", { name: "Athlete" })).toBeVisible();

    const bodies = await Promise.all(flights);
    expect(bodies.filter((body) => body.includes("hidden-row"))).toHaveLength(1);
    for (const body of bodies) expectNothingHidden(body);
  });
});

test("a singles side without a name keeps its remove control and has its stats", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(
    next,
    mockLoggedGame({
      id: "game-hidden-singles",
      sides: [
        mockSingles(alice, { id: "side-alice" }),
        { ...mockSingles(null, { id: "side-hidden" }), athletes: [hiddenAthlete] },
      ],
    }),
    {
      TENNIS: [
        mockTennisStatsRow({ id: "1", athlete: { id: aliceAthlete.id }, aces: 3 }),
        mockTennisStatsRow({ id: "2", athlete: { id: hiddenAthlete.id }, aces: 5 }),
      ],
    },
  );
  await page.goto("/en/game/game-hidden-singles");

  const grid = page.getByRole("grid", { name: "Players" });
  await expect(grid.getByRole("gridcell", { name: "Athlete, Aces, 5" })).toBeVisible();
  await expect(grid.getByRole("gridcell", { name: "Alice Example, Aces, 3" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove member Athlete" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Athlete" })).toHaveCount(0);
});
