import type { Page } from "@playwright/test";
import {
  LeaguePageDocument,
  SeasonStandingsDocument,
  SeasonTeamsDocument,
} from "@/app/[locale]/league/[id]/(public)/league-page.generated";
import { SeasonGamesDocument } from "@/app/api/read/season-games/season-games.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import {
  mockLeague,
  mockSeasonGame,
  mockSeasonGames,
  mockSide,
  mockStandingsRow,
} from "../fixtures/mock-data/league";
import { expectSignInState } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const LEAGUE = "/en/league/7";

async function openTab(page: Page, name: string) {
  const tab = page.getByRole("tab", { name });
  await waitUntilLive(tab);
  await tab.click();
  await expect(page.getByRole("tabpanel", { name })).toBeVisible();
  return page.getByRole("tabpanel", { name });
}

function scrollsSideways(page: Page) {
  return page.evaluate(() => {
    const boxes = [document.documentElement, ...document.querySelectorAll("main *")];
    return boxes.some((box) => {
      const { overflowX } = getComputedStyle(box);
      const canScroll = box === document.documentElement || overflowX === "auto";
      return canScroll && box.scrollWidth > box.clientWidth;
    });
  });
}

test.describe("League Page", () => {
  test("[CRITICAL] unauthenticated: shows the schedule by day, the table and the teams", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next);
    answerSeason(next, {
      games: [
        mockSeasonGame({
          id: "game-played",
          gameStatus: "FINALIZED",
          sides: [mockSide("Reds", 3), mockSide("Blues", 1)],
        }),
        mockSeasonGame({ id: "game-late", startDate: "2027-01-13T04:30:00Z" }),
      ],
    });
    await page.goto(LEAGUE);

    await expect(page.getByRole("heading", { level: 1, name: "Autumn League" })).toBeVisible();
    await expect(page).toHaveTitle("Autumn League | Playground");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(page.getByText("Autumn 2026")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Season" })).toHaveCount(0);

    const firstDay = page.getByRole("region", { name: "Tuesday, Jan 5, 2027" });
    await expect(
      firstDay.getByRole("link", { name: "7:00 PM Final Reds 3 Blues 1" }),
    ).toHaveAttribute("href", "/en/game/game-played");
    await expect(
      page.getByRole("region", { name: "Tuesday, Jan 12, 2027" }).getByRole("link"),
    ).toHaveAccessibleName("11:30 PM Reds Blues");

    const table = await openTab(page, "Table");
    await expect(table.getByRole("row").nth(1)).toHaveText(/^1Reds0000–$/);
    await expect(page.getByRole("tabpanel")).toHaveCount(1);

    const teams = await openTab(page, "Teams");
    await expect(teams.getByRole("listitem")).toHaveText(["Reds", "Blues"]);
    await expect(page).toHaveURL(/\/en\/league\/7\?tab=teams$/);

    await page.goBack();
    await expect(page.getByRole("tabpanel", { name: "Table" })).toBeVisible();
  });

  test("a league that is not there and one that may not be seen look the same", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const errors = [
      { message: "", locations: [], path: ["league"], extensions: { classification: "FORBIDDEN" } },
    ];
    next.onFetch(
      answer(LeaguePageDocument, ({ id }) =>
        id === "hidden" ? { data: { league: null }, errors } : { data: { league: null } },
      ),
    );
    const looks = [];
    for (const id of ["missing", "hidden"]) {
      await page.goto(`/en/league/${id}`);
      await expectSignInState(page, `/en/league/${id}`);
      await expect(page).toHaveTitle("League | Playground");
      looks.push(await page.locator("#main-content").innerText());
    }
    expect(looks[1]).toBe(looks[0]);
  });

  test("a season that is not in the league is not found, for a visitor too", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next);
    await page.goto(`${LEAGUE}?season=1`);
    await expect(page.getByText("Page not found")).toBeVisible();
  });

  test("a person who is signed in is told that the league is not found", async ({
    authenticatedPage: page,
    next,
  }) => {
    next.onFetch(answer(LeaguePageDocument, () => ({ data: { league: null } })));
    await page.goto(LEAGUE);
    await expect(page.getByText("Page not found")).toBeVisible();
  });

  const parts = [
    { tab: "Games", part: "games", document: SeasonGamesDocument },
    { tab: "Table", part: "standings", document: SeasonStandingsDocument },
    { tab: "Teams", part: "teams", document: SeasonTeamsDocument },
  ] as const;
  for (const { tab, part, document } of parts) {
    test(`${tab} that cannot be read leaves the other parts standing, and can be tried again`, async ({
      unauthenticatedPage: page,
      next,
    }) => {
      answerLeague(next);
      answerSeason(next, {}, part);
      let isBroken = true;
      const season = {
        games: mockSeasonGames(),
        standings: [mockStandingsRow("Reds")],
        teams: { edges: [{ node: { id: "1", name: "Reds", color: null } }] },
      };
      next.onFetch(
        answer(document as typeof SeasonGamesDocument, () =>
          isBroken ? new Response(null, { status: 500 }) : { data: { league: { season } } },
        ),
      );
      await page.goto(LEAGUE);

      for (const { tab: other } of parts.filter((one) => one.tab !== tab)) {
        const panel = await openTab(page, other);
        await expect(panel.getByText("Reds")).toBeVisible();
        await expect(panel.getByRole("alert")).toHaveCount(0);
      }
      const panel = await openTab(page, tab);
      await expect(panel.getByRole("alert")).toHaveText("Something went wrong");

      isBroken = false;
      await panel.getByRole("button", { name: "Try again" }).click();
      await expect(panel.getByText("Reds")).toBeVisible();
    });
  }

  test("without a running season the newest one is shown, and an earlier one can be chosen", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next, {
      currentSeason: null,
      seasons: {
        edges: [
          { node: { id: "72", name: "Spring 2027" } },
          { node: { id: "71", name: "Autumn 2026" } },
        ],
      },
    });
    answerSeason(next, {}, "teams");
    next.onFetch(
      answer(SeasonTeamsDocument, ({ seasonId }) => {
        const node = { id: seasonId, name: `Team of ${seasonId}`, color: null };
        return { data: { league: { season: { teams: { edges: [{ node }] } } } } };
      }),
    );
    await page.goto(`${LEAGUE}?tab=teams`);
    const season = page.getByRole("combobox", { name: "Season" });
    await expect(season).toContainText("Spring 2027");
    await expect(page.getByText("Team of 72")).toBeVisible();
    await waitUntilLive(season);

    await season.click();
    await page.getByRole("option", { name: "Autumn 2026" }).click();

    await expect(page.getByText("Team of 71")).toBeVisible();
    await expect(season).toContainText("Autumn 2026");
    await expect(page).toHaveURL(/\?tab=teams&season=71$/);
  });

  test("a tab pressed while the chosen season is loading keeps that season", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const league = mockLeague({
      currentSeason: { id: "72" },
      seasons: {
        edges: [
          { node: { id: "72", name: "Spring 2027" } },
          { node: { id: "71", name: "Autumn 2026" } },
        ],
      },
    });
    let mayAnswer: PromiseWithResolvers<void> | null = null;
    next.onFetch(
      answer(LeaguePageDocument, async () => {
        await mayAnswer?.promise;
        return { data: { league } };
      }),
    );
    answerSeason(next, {}, "standings");
    next.onFetch(
      answer(SeasonStandingsDocument, ({ seasonId }) => {
        const standings = [mockStandingsRow(`Team of ${seasonId}`)];
        return { data: { league: { season: { standings } } } };
      }),
    );
    await page.goto(LEAGUE);
    const season = page.getByRole("combobox", { name: "Season" });
    await waitUntilLive(season);
    await expect(page.getByRole("tabpanel", { name: "Games" }).getByText("Reds")).toBeVisible();

    mayAnswer = Promise.withResolvers<void>();
    await season.click();
    await page.getByRole("option", { name: "Autumn 2026" }).click({ scroll: "none" });
    const table = await openTab(page, "Table");
    await expect(season).toContainText("Autumn 2026");
    mayAnswer.resolve();

    await expect(table.getByText("Team of 71")).toBeVisible();
    await expect(season).toContainText("Autumn 2026");
    await expect(page).toHaveURL(/\/en\/league\/7\?season=71&tab=table$/);

    await page.goBack();
    await expect(page.getByRole("tabpanel", { name: "Games" })).toBeVisible();
    await expect(season).toContainText("Spring 2027");
    await expect(page).toHaveURL(/\/en\/league\/7$/);
  });

  test("the shown season stays until the chosen one's table is there, and then the page says so", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next, {
      currentSeason: { id: "72" },
      seasons: {
        edges: [
          { node: { id: "72", name: "Spring 2027" } },
          { node: { id: "71", name: "Autumn 2026" } },
        ],
      },
    });
    answerSeason(next, {}, "standings");
    const isAsked = Promise.withResolvers<void>();
    const mayAnswer = Promise.withResolvers<void>();
    next.onFetch(
      answer(SeasonStandingsDocument, async ({ seasonId }) => {
        if (seasonId === "71") {
          isAsked.resolve();
          await mayAnswer.promise;
        }
        const standings = [mockStandingsRow(`Team of ${seasonId}`)];
        return { data: { league: { season: { standings } } } };
      }),
    );
    await page.goto(`${LEAGUE}?tab=table`);
    const season = page.getByRole("combobox", { name: "Season" });
    await expect(page.getByText("Team of 72")).toBeVisible();
    await waitUntilLive(season);

    await season.click();
    await page.getByRole("option", { name: "Autumn 2026" }).click();
    await isAsked.promise;
    await expect(page.getByRole("status").getByText("Loading…")).toBeAttached();
    await expect(page.getByText("Team of 72")).toBeVisible();
    await expect(page.getByText("Content updated")).toHaveCount(0);

    mayAnswer.resolve();
    await expect(page.getByText("Team of 71")).toBeVisible();
    await expect(page.getByText("Content updated")).toHaveCount(1);
  });

  test("a table that cannot be read in the chosen season either brings an alert of its own", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next, {
      currentSeason: { id: "72" },
      seasons: {
        edges: [
          { node: { id: "72", name: "Spring 2027" } },
          { node: { id: "71", name: "Autumn 2026" } },
        ],
      },
    });
    answerSeason(next, {}, "standings");
    next.onFetch(answer(SeasonStandingsDocument, () => new Response(null, { status: 500 })));
    await page.goto(`${LEAGUE}?tab=table`);
    const season = page.getByRole("combobox", { name: "Season" });
    await waitUntilLive(season);
    const alert = page.getByRole("tabpanel", { name: "Table" }).getByRole("alert");
    const firstAlert = await alert.elementHandle();

    await season.click();
    await page.getByRole("option", { name: "Autumn 2026" }).click();
    await expect(page.getByText("Content updated")).toHaveCount(1);

    await expect(alert).toHaveText("Something went wrong");
    expect(await firstAlert?.evaluate((element) => element.isConnected)).toBe(false);
  });

  test("a season without games and teams says so", async ({ unauthenticatedPage: page, next }) => {
    answerLeague(next);
    answerSeason(next, { games: [], standings: [], teams: [] });
    await page.goto(LEAGUE);

    await expect(page.getByText("The schedule is not out yet")).toBeVisible();
    for (const tab of ["Table", "Teams"]) {
      await expect((await openTab(page, tab)).getByText("No teams yet")).toBeVisible();
    }
  });

  test("a league without a season says that the schedule is not out", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next, { currentSeason: null, seasons: { edges: [] } });
    await page.goto(LEAGUE);

    await expect(page.getByText("The schedule is not out yet")).toBeVisible();
  });

  test("the next games come once when the end of the list comes into view", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const firstGames = Array.from({ length: 20 }, (_, index) =>
      mockSeasonGame({ id: `game-${index}` }),
    );
    const asked: unknown[] = [];
    answerLeague(next);
    answerSeason(next, {}, "games");
    next.onFetch(
      answer(SeasonGamesDocument, ({ after }) => {
        asked.push(after);
        const games = after
          ? mockSeasonGames([mockSeasonGame({ id: "game-last" })])
          : mockSeasonGames(firstGames, "cursor-20");
        return { data: { league: { season: { games } } } };
      }),
    );
    await page.goto(LEAGUE);
    const games = page.getByRole("region", { name: "Tuesday, Jan 5, 2027" }).getByRole("link");
    await expect(games).toHaveCount(20);
    await waitUntilLive(games.last());

    await games.last().scrollIntoViewIfNeeded();
    await expect(games).toHaveCount(21);
    await games.last().scrollIntoViewIfNeeded();
    await openTab(page, "Table");

    expect(asked).toEqual([undefined, "cursor-20"]);
  });

  test("on a phone of 320 pixels, a long name of the chosen season ends in an ellipsis, and the list shows it whole", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const name = "The season of the Northside Wanderers and Friends in 2027";
    answerLeague(next, {
      seasons: {
        edges: [{ node: { id: "71", name } }, { node: { id: "70", name: "Spring 2026" } }],
      },
    });
    answerSeason(next);
    await page.goto(LEAGUE);
    await expect(page.getByRole("link", { name: /Reds/ })).toBeVisible();

    const chosen = page.getByRole("combobox", { name: "Season" }).getByText(name);
    // Browsers draw the ellipsis only in a block, not in a flex box.
    await expect(chosen).toHaveCSS("display", "block");
    await expect(chosen).toHaveCSS("text-overflow", "ellipsis");
    await expect(chosen).toHaveCSS("white-space", "nowrap");
    expect(await chosen.evaluate((text) => text.scrollWidth > text.clientWidth)).toBe(true);

    const select = page.getByRole("combobox", { name: "Season" });
    await waitUntilLive(select);
    await select.click();
    const row = page.getByRole("option", { name });
    await expect(row).toBeVisible();
    expect(await row.evaluate((option) => option.scrollWidth <= option.clientWidth)).toBe(true);
  });

  test("everything fits on a phone of 320 pixels, also with long names", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const long = "Northside Wanderers and Friends";
    const unbroken = "Donaudampfschifffahrtsgesellschaft";
    const played = { gamesPlayed: 12, wins: 10, ties: 1, losses: 1, winPct: 0.875 };
    answerLeague(next, {
      name: `${unbroken} League`,
      seasons: {
        edges: [
          { node: { id: "71", name: `The season of the ${long} in 2027` } },
          { node: { id: "70", name: "Spring 2026" } },
        ],
      },
    });
    answerSeason(next, {
      games: [
        mockSeasonGame({
          gameStatus: "COMPLETE",
          sides: [mockSide(long, 103), mockSide(unbroken, 98)],
        }),
      ],
      standings: [mockStandingsRow(long, played), mockStandingsRow(unbroken, { ...played, rank: 12 })],
      teams: [{ id: "1", name: unbroken, color: "red" }],
    });
    await page.goto(LEAGUE);
    await expect(page.getByText("Not confirmed yet")).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);

    const table = await openTab(page, "Table");
    await expect(table.getByRole("columnheader", { name: "Lost" })).toBeInViewport({ ratio: 1 });
    expect(await scrollsSideways(page)).toBe(false);

    await openTab(page, "Teams");
    expect(await scrollsSideways(page)).toBe(false);
  });
});
