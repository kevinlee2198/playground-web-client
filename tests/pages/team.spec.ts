import { TeamPageDocument, TeamRecordsDocument } from "@/features/league/team-page.generated";
import { SeasonGamesDocument } from "@/features/league/reads/season-games.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerRecord, answerSeasonGames, answerTeam, askedList } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import {
  mockSeasonGame,
  mockSeasonGames,
  mockSide,
  mockTeam,
} from "../fixtures/mock-data/league";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { expectSignInState } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";

const TEAM = "/en/league/7/team/9";

test.describe("Team Page", () => {
  test("[CRITICAL] unauthenticated: shows the team's name, record and own games", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerTeam(next);
    answerRecord(next);
    const askedTeams = new Set<string | null | undefined>();
    next.onFetch(
      answer(SeasonGamesDocument, (variables) => {
        askedTeams.add(variables.filter.leagueTeamId);
        const games = {
          coming: [mockSeasonGame({ id: "game-coming" })],
          underWay: [],
          earlier: [
            mockSeasonGame({
              id: "game-over",
              startDate: "2026-12-16T00:00:00Z",
              gameStatus: "FINALIZED",
              sides: [mockSide("Reds", 3), mockSide("Blues", 1)],
            }),
          ],
        };
        const shown = mockSeasonGames(games[askedList(variables)]);
        return { data: { league: { season: { games: shown } } } };
      }),
    );
    await page.goto(TEAM);

    await expect(page.getByRole("heading", { level: 1, name: "Reds" })).toBeVisible();
    await expect(page).toHaveTitle("Reds, Autumn League | Playground");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(page.getByText("2nd · 3 wins, 1 loss")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Autumn League · Autumn 2026" }),
    ).toHaveAttribute("href", "/en/league/7?season=71");
    await expect(page.getByRole("link", { name: "7:00 PM Reds Blues" })).toHaveAttribute(
      "href",
      "/en/game/game-coming",
    );

    const earlier = page.getByRole("tab", { name: "Earlier games" });
    await waitUntilLive(earlier);
    await earlier.click();
    await expect(page.getByRole("link", { name: "7:00 PM Final Reds 3 Blues 1" })).toBeVisible();
    expect([...askedTeams]).toEqual(["9"]);
  });

  test("a team of another league, a hidden league and an unknown one look the same to a visitor", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const errors = [
      { message: "", locations: [], path: ["league"], extensions: { classification: "FORBIDDEN" } },
    ];
    next.onFetch(
      answer(TeamPageDocument, ({ leagueId }) => {
        if (leagueId === "hidden") return { data: { league: null }, errors };
        return { data: { league: leagueId === "7" ? { ...mockTeam(), team: null } : null } };
      }),
    );
    const looks = [];
    for (const league of ["7", "hidden", "missing"]) {
      const address = `/en/league/${league}/team/9`;
      await page.goto(address);
      await expectSignInState(page, address);
      await expect(page).toHaveTitle("Team | Playground");
      looks.push(await page.locator("#main-content").innerText());
    }
    expect(new Set(looks).size).toBe(1);
  });

  test("a person who is signed in is told that a team of another league is not found", async ({
    authenticatedPage: page,
    next,
  }) => {
    next.onFetch(
      answer(TeamPageDocument, () => ({ data: { league: { ...mockTeam(), team: null } } })),
    );
    await page.goto(TEAM);

    await expect(page.getByText("Page not found")).toBeVisible();
  });

  test("a record that cannot be read leaves the games standing, and can be tried again", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerTeam(next);
    answerSeasonGames(next);
    let isBroken = true;
    const standings = [
      { team: { id: "9" }, rank: 1, wins: 1, ties: 0, losses: 0, gamesPlayed: 1 },
    ];
    next.onFetch(
      answer(TeamRecordsDocument, () =>
        isBroken
          ? new Response(null, { status: 500 })
          : { data: { league: { season: { standings } } } },
      ),
    );
    await page.goto(TEAM);
    await expect(page.getByRole("link", { name: /Reds Blues/ })).toBeVisible();
    const alert = page.locator("#main-content").getByRole("alert");
    await expect(alert).toHaveText("Something went wrong");
    const shownAlert = await alert.elementHandle();

    const earlier = page.getByRole("tab", { name: "Earlier games" });
    await waitUntilLive(earlier);
    await earlier.click();
    await expect(page.getByText("No earlier games")).toBeVisible();
    await expect(page).toHaveURL(/\?when=earlier$/);
    expect(await shownAlert?.evaluate((element) => element.isConnected)).toBe(true);

    isBroken = false;
    const retry = page.getByRole("button", { name: "Try again" });
    await waitUntilLive(retry);
    await retry.click();
    await expect(page.getByText("1st · 1 win, 0 losses")).toBeVisible();
  });

  test("everything fits on a phone of 320 pixels, also with long names", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const unbroken = "Donaudampfschifffahrtsgesellschaft";
    answerTeam(next, {
      name: unbroken,
      season: { id: "71", name: `The season of the ${unbroken}` },
    });
    answerRecord(next);
    answerSeasonGames(next, { coming: [mockSeasonGame({ sides: [mockSide(unbroken)] })] });
    await page.goto(TEAM);

    await expect(page.getByRole("link", { name: `7:00 PM ${unbroken}` })).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
  });
});
