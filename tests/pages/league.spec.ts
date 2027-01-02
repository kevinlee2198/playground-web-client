import type { Page } from "@playwright/test";
import { LeaguePageDocument, SeasonTablesDocument } from "@/features/league/league-page.generated";
import {
  SeasonGamesDocument,
  type SeasonGamesQueryVariables,
} from "@/features/league/reads/season-games.generated";
import { SeasonTeamsDocument } from "@/features/league/reads/season-teams.generated";
import { answer } from "../fixtures/graphql-mock";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import {
  answerLeague,
  answerOwnTeams,
  answerSeason,
  askedList,
} from "../fixtures/league-answers";
import { answerLeagueMembers } from "../fixtures/member-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockResult } from "../fixtures/mock-data/games";
import {
  mockLeague,
  mockSeason,
  mockSeasonGame,
  mockSeasonGames,
  mockSeasonTable,
  mockSeasonTeam,
  mockSeasonTeams,
  mockSide,
  mockStandingsRow,
} from "../fixtures/mock-data/league";
import { expectSignInState } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const LEAGUE = "/en/league/7";

async function openTab(page: Page, name: string) {
  const tab = page.getByRole("tab", { name, exact: true });
  await waitUntilLive(tab);
  await tab.click();
  await expect(page.getByRole("tabpanel", { name, exact: true })).toBeVisible();
  return page.getByRole("tabpanel", { name, exact: true });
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
          gameStatus: "COMPLETE",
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
    await expect(table.getByRole("row").nth(1)).toHaveText(/^1Reds00000000$/);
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
    { tab: "Table", part: "tables", document: SeasonTablesDocument },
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
      const seasonFor = (variables: SeasonGamesQueryVariables) => ({
        games: mockSeasonGames(
          variables.filter && askedList(variables) !== "coming" ? [] : undefined,
        ),
        tables: [mockSeasonTable([mockStandingsRow("Reds")])],
        ...mockSeasonTeams([mockSeasonTeam({ name: "Reds" })]),
      });
      next.onFetch(
        answer(document as typeof SeasonGamesDocument, (variables) =>
          isBroken
            ? new Response(null, { status: 500 })
            : { data: { league: { season: seasonFor(variables) } } },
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
          { node: mockSeason({ id: "72", name: "Spring 2027" }) },
          { node: mockSeason() },
        ],
      },
    });
    answerSeason(next, {}, "teams");
    next.onFetch(
      answer(SeasonTeamsDocument, ({ seasonId }) => {
        const team = mockSeasonTeam({ name: `Team of ${seasonId}` });
        return { data: { league: { season: mockSeasonTeams([team]) } } };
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
          { node: mockSeason({ id: "72", name: "Spring 2027" }) },
          { node: mockSeason() },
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
    answerSeason(next, {}, "tables");
    next.onFetch(
      answer(SeasonTablesDocument, ({ seasonId }) => {
        const tables = [mockSeasonTable([mockStandingsRow(`Team of ${seasonId}`)])];
        return { data: { league: { season: { tables } } } };
      }),
    );
    await page.goto(LEAGUE);
    const season = page.getByRole("combobox", { name: "Season" });
    await waitUntilLive(season);
    await expect(page.getByRole("tabpanel", { name: "Games", exact: true }).getByText("Reds")).toBeVisible();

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
    await expect(page.getByRole("tabpanel", { name: "Games", exact: true })).toBeVisible();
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
          { node: mockSeason({ id: "72", name: "Spring 2027" }) },
          { node: mockSeason() },
        ],
      },
    });
    answerSeason(next, {}, "tables");
    const isAsked = Promise.withResolvers<void>();
    const mayAnswer = Promise.withResolvers<void>();
    next.onFetch(
      answer(SeasonTablesDocument, async ({ seasonId }) => {
        if (seasonId === "71") {
          isAsked.resolve();
          await mayAnswer.promise;
        }
        const tables = [mockSeasonTable([mockStandingsRow(`Team of ${seasonId}`)])];
        return { data: { league: { season: { tables } } } };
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
          { node: mockSeason({ id: "72", name: "Spring 2027" }) },
          { node: mockSeason() },
        ],
      },
    });
    answerSeason(next, {}, "tables");
    next.onFetch(answer(SeasonTablesDocument, () => new Response(null, { status: 500 })));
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

  test("[CRITICAL] unauthenticated: the earlier games are asked from the server, the latest first, page after page", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const over = (id: string, startDate: string) =>
      mockSeasonGame({
        id,
        startDate,
        gameStatus: "COMPLETE",
        sides: [mockSide("Reds", 3), mockSide("Blues", 1)],
      });
    const asked: SeasonGamesQueryVariables[] = [];
    answerLeague(next);
    answerSeason(next, {}, "games");
    next.onFetch(
      answer(SeasonGamesDocument, (variables) => {
        const list = askedList(variables);
        if (list === "earlier") asked.push(variables);
        const games = {
          coming: mockSeasonGames([mockSeasonGame({ id: "game-coming" })]),
          underWay: mockSeasonGames([
            mockSeasonGame({
              id: "game-live",
              startDate: "2026-12-29T04:30:00Z",
              gameStatus: "IN_PROGRESS",
            }),
          ]),
          earlier: variables.after
            ? mockSeasonGames([over("game-first", "2026-12-16T00:00:00Z")])
            : mockSeasonGames([over("game-latest", "2026-12-29T00:00:00Z")], "cursor-20"),
        };
        return { data: { league: { season: { games: games[list] } } } };
      }),
    );
    await page.goto(LEAGUE);
    const coming = page.getByRole("tabpanel", { name: "Coming" });
    await expect(coming.getByRole("heading", { level: 2 })).toHaveText([
      "Monday, Dec 28, 2026",
      "Tuesday, Jan 5, 2027",
    ]);
    await expect(coming.getByRole("link", { name: /Live/ })).toHaveAttribute(
      "href",
      "/en/game/game-live",
    );

    const earlier = await openTab(page, "Earlier games");
    await expect(earlier.getByRole("heading", { level: 2 })).toHaveText([
      "Monday, Dec 28, 2026",
      "Tuesday, Dec 15, 2026",
    ]);
    await expect(page).toHaveURL(/\?when=earlier$/);
    expect(asked.map(({ after }) => after)).toEqual([undefined, "cursor-20"]);
    expect(asked[1]).toEqual({ ...asked[0], after: "cursor-20" });

    await page.reload();
    await expect(earlier.getByRole("link", { name: /Final Reds 3 Blues 1/ })).toHaveCount(2);
  });

  test("a season without games and teams says so", async ({ unauthenticatedPage: page, next }) => {
    answerLeague(next);
    answerSeason(next, { games: [], tables: [mockSeasonTable([])], teams: [] });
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
      answer(SeasonGamesDocument, ({ after, ...list }) => {
        if (askedList(list) !== "coming") {
          return { data: { league: { season: { games: mockSeasonGames([]) } } } };
        }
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

  const first = { id: "1", name: "Division 1", canDelete: false };
  const second = { id: "2", name: "Division 2", canDelete: false };
  const divided = {
    seasons: { edges: [{ node: mockSeason({ divisions: [first, second] }) }] },
  };
  const ofDivisions = {
    tables: [
      mockSeasonTable([mockStandingsRow("Reds")], first),
      mockSeasonTable([mockStandingsRow("Foxes")], second),
      mockSeasonTable([mockStandingsRow("Golds")]),
    ],
    teams: [
      mockSeasonTeam({ id: "1", name: "Reds", division: first }),
      mockSeasonTeam({ id: "2", name: "Foxes", division: second }),
      mockSeasonTeam({ id: "3", name: "Golds" }),
    ],
  };

  test("[CRITICAL] unauthenticated: the chosen division holds for the games, the table and the teams, and its link can be sent", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerLeague(next, divided);
    answerSeason(next, ofDivisions, "games");
    next.onFetch(
      answer(SeasonGamesDocument, (variables) => {
        const { divisionId } = variables.filter;
        const inFirst = mockSeasonGame({
          id: "game-1",
          sides: [mockSide("Reds", null, first), mockSide("Blues", null, first)],
        });
        const inSecond = mockSeasonGame({
          id: "game-2",
          sides: [mockSide("Foxes", null, second), mockSide("Owls", null, second)],
        });
        const games = divisionId === "2" ? [inSecond] : [inFirst, inSecond];
        const shown = askedList(variables) === "coming" ? games : [];
        return { data: { league: { season: { games: mockSeasonGames(shown) } } } };
      }),
    );
    await page.goto(LEAGUE);
    const division = page.getByRole("combobox", { name: "Division" });
    await expect(division).toContainText("All");
    await expect(page.getByRole("link", { name: /^7:00 PM/ })).toHaveCount(2);
    await waitUntilLive(division);

    await division.click();
    await expect(page.getByRole("option")).toHaveText(["All", "Division 1", "Division 2"]);
    await page.getByRole("option", { name: "Division 2" }).click();
    const games = page.getByRole("link", { name: /^7:00 PM/ });
    await expect(games).toHaveCount(1);
    await expect(games).toHaveAccessibleName("7:00 PM Foxes Owls Division 2");

    await expect((await openTab(page, "Table")).getByRole("table")).toHaveCount(1);
    const teams = await openTab(page, "Teams");
    await expect(teams.getByRole("listitem")).toHaveText(["Foxes"]);
    await expect(page).toHaveURL(/\?division=2&tab=teams$/);

    await page.reload();
    await expect(division).toContainText("Division 2");
    await expect(teams.getByRole("listitem")).toHaveText(["Foxes"]);
  });

  test("somebody on two teams sees the next game of both, and the own divisions first", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerLeague(next, { ...divided, viewerMember: { id: "member-me" } });
    answerOwnTeams(next, [
      { id: "team-Foxes", division: second },
      { id: "team-Golds", division: null },
    ]);
    answerSeason(next, ofDivisions, "games");
    answerLeagueMembers(next, () => []);
    next.onFetch(
      answer(SeasonGamesDocument, (variables) => {
        const { leagueTeamId } = variables.filter;
        const game = leagueTeamId
          ? [mockSeasonGame({ id: leagueTeamId, sides: [mockSide(leagueTeamId)] })]
          : [];
        return { data: { league: { season: { games: mockSeasonGames(game) } } } };
      }),
    );
    await page.goto(`${LEAGUE}?division=99`);

    const own = page.getByRole("region", { name: "Your next game" });
    await expect(own.getByRole("link")).toHaveCount(2);
    await expect(page.getByRole("combobox", { name: "Division" })).toContainText("All");

    const table = await openTab(page, "Table");
    await expect(table.getByRole("heading", { level: 2 })).toHaveText([
      "Division 2",
      "Division 1",
      "Other teams",
    ]);
    await expect(table.getByText("Your team")).toHaveCount(2);
  });

  test("on a phone of 320 pixels, a long name of the chosen season ends in an ellipsis, and the list shows it whole", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const name = "The season of the Northside Wanderers and Friends in 2027";
    answerLeague(next, {
      seasons: {
        edges: [{ node: mockSeason({ name }) }, { node: mockSeason({ id: "70", name: "Spring 2026" }) }],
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
    const played = { gamesPlayed: 12, wins: 10, ties: 1, losses: 1, points: null, winPct: 1 };
    const division = { id: "5", name: `${unbroken} of the North`, canDelete: false };
    answerLeague(next, {
      name: `${unbroken} League`,
      seasons: {
        edges: [
          {
            node: mockSeason({
              name: `The season of the ${long} in 2027`,
              divisions: [division],
            }),
          },
          { node: mockSeason({ id: "70", name: "Spring 2026" }) },
        ],
      },
    });
    answerSeason(next, {
      games: [
        mockSeasonGame({
          gameStatus: "COMPLETE",
          result: mockResult({ state: "NOT_CONFIRMED" }),
          sides: [mockSide(long, 103), mockSide(unbroken, 98)],
        }),
      ],
      tables: [
        mockSeasonTable(
          [
            mockStandingsRow(long, { ...played, aheadBy: "HEAD_TO_HEAD" }),
            mockStandingsRow(unbroken, { ...played, rank: 12 }),
          ],
          division,
        ),
      ],
      teams: [mockSeasonTeam({ name: unbroken, color: "red", division })],
    });
    await page.goto(`${LEAGUE}?division=5`);
    await expect(page.getByText("Not confirmed yet")).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);

    const table = await openTab(page, "Table");
    await expect(table.getByRole("columnheader", { name: "Win percentage" })).toBeInViewport({
      ratio: 1,
    });
    expect(await scrollsSideways(page)).toBe(false);

    const teams = await openTab(page, "Teams");
    await expect(teams.getByRole("link", { name: unbroken })).toHaveAttribute(
      "href",
      "/en/league/7/team/1",
    );
    expect(await scrollsSideways(page)).toBe(false);
  });
});
