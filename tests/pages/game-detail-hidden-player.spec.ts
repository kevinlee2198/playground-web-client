import type { Page } from "@playwright/test";
import { answerGamePage } from "../fixtures/game-answers";
import { serveGameEvents } from "../fixtures/game-events";
import { mockBasketballStatsRow, mockTennisStatsRow } from "../fixtures/mock-data/game-stats";
import {
  mockAthletes,
  mockGame,
  mockLoggedGame,
  mockSingles,
  mockTeam,
  mockUserRef,
  nameless,
  type MockSide,
} from "../fixtures/mock-data/games";
import { test, expect } from "../fixtures/test-fixtures";

type MockAthlete = MockSide["athletes"][number];

const alice = mockUserRef("user-alice", "Alice Example");
const carol = mockUserRef("user-carol", "Carol Hidden");

const [aliceAthlete, carolAthlete] = mockAthletes(alice, carol);
const hiddenAthlete = { id: carolAthlete.id, person: nameless };

const HIDDEN_VALUES = ["Carol", carol.username, carol.id];

function shownPage(page: Page): Promise<string> {
  return page.evaluate(() => {
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll("script").forEach((script) => script.remove());
    return body.outerHTML;
  });
}

test("a member who loses their name while the page is open keeps their stats as Athlete, and nothing says who it was", async ({
  authenticatedPage: page,
  next,
}) => {
  const gameWith = (revision: number, carolsPlace: MockAthlete) =>
    mockGame({
      id: "game-hidden-team",
      revision,
      gameStatus: "IN_PROGRESS",
      sides: [mockTeam({ id: "team-home", name: "Home", athletes: [aliceAthlete, carolsPlace] })],
    });
  answerGamePage(next, gameWith(1, carolAthlete), {
    BASKETBALL: [
      mockBasketballStatsRow({ id: "1", athlete: { id: aliceAthlete.id }, points: 10 }),
      mockBasketballStatsRow({ id: "2", athlete: { id: carolAthlete.id }, points: 11 }),
    ],
  });
  const events = await serveGameEvents(page);
  await page.goto("/en/game/game-hidden-team");
  const grid = page.getByRole("grid", { name: "Home" });
  await expect(grid.getByRole("gridcell", { name: "Carol Hidden, Points, 11" })).toBeVisible();

  (await events.subscription()).change(gameWith(2, hiddenAthlete));

  await expect(grid.getByRole("gridcell", { name: "Athlete, Points, 11" })).toBeVisible();
  await expect(grid.getByRole("rowheader")).toHaveText([/Athlete/, /Alice Example/]);
  await expect(page.getByRole("link", { name: "Athlete" })).toHaveCount(0);
  const shown = (await shownPage(page)).replaceAll(carolAthlete.id, "");
  for (const value of HIDDEN_VALUES) expect(shown).not.toContain(value);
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
