import type { Page } from "@playwright/test";
import { UpdateGameDocument } from "@/features/game-page/game-lifecycle.generated";
import type { UpdateGameInput } from "@/graphql/inputs.generated";
import { answerGamePage } from "../fixtures/game-answers";
import { answerGames } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockGameCard } from "../fixtures/mock-data/game-cards";
import { belongsToSeason } from "../fixtures/mock-data/games";
import { mockSeason } from "../fixtures/mock-data/league";
import { expect, test } from "../fixtures/test-fixtures";

const leagueGame = { ...belongsToSeason, kind: "REGULAR", visibility: "PRIVATE" } as const;

function seasonLink(page: Page) {
  return page.getByRole("main").getByRole("link", { name: "City League · Fall 2026" });
}

async function expectToSayWhereAndWho(page: Page) {
  await expect(seasonLink(page)).toBeVisible();
  await expect(
    page.getByRole("main").getByText("Who can see this: Only City League"),
  ).toBeVisible();
}

test("a card and the game's page say the same about a league's game, and lead to its season", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGames(next, [mockGameCard(leagueGame)]);
  answerGamePage(next, leagueGame);
  answerLeague(next, {
    name: "City League",
    seasons: { edges: [{ node: mockSeason({ name: "Fall 2026" }) }] },
  });
  answerSeason(next);

  await page.goto("/en/games");
  await expectToSayWhereAndWho(page);

  const { width, height } = (await seasonLink(page).boundingBox())!;
  expect(height).toBeGreaterThanOrEqual(24);
  await seasonLink(page).click({ trial: true, position: { x: width / 2, y: height - 2 }, timeout: 5000 });

  await page.getByRole("main").getByRole("link", { name: /Only City League/ }).click();
  await expect(page).toHaveURL(/\/en\/game\/game-1$/);
  await expectToSayWhereAndWho(page);

  await seasonLink(page).click();
  await expect(page).toHaveURL(/\/en\/league\/7\?season=71$/);
  await expect(page.getByRole("heading", { name: "City League" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Reds/ }).first()).toBeVisible();
});

test("who may edit a league's game but not set who can see it saves another change, and sends neither that nor who enters stats", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: UpdateGameInput[] = [];
  answerGamePage(next, { ...leagueGame, canSetVisibility: false });
  next.onFetch(
    answer(UpdateGameDocument, ({ input }) => {
      sent.push(input);
      return { data: { updateGame: { __typename: "UpdateGameResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-1");
  const menuButton = page.getByRole("button", { name: "More options" });
  await waitUntilLive(menuButton);
  await menuButton.click();
  await page.getByRole("menuitem", { name: "Edit Game" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Game" });

  await expect(dialog.getByText("Who can see this: Only City League")).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Game Rules" }).click();
  await dialog.getByLabel(/periods/i).fill("2");
  await dialog.getByRole("button", { name: "Save" }).click();

  await expect(dialog).toBeHidden();
  expect(sent).toEqual([{ id: "game-1", metadata: { basketball: { periods: 2 } } }]);
});

test("a card shows the focus of its own link, and not of the season's link on it", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGames(next, [mockGameCard(leagueGame)]);
  await page.goto("/en/games");
  await expectToSayWhereAndWho(page);
  await page.addStyleTag({ content: "* { transition: none !important }" });

  const gameLink = page.getByRole("main").getByRole("link", { name: /Only City League/ });
  const card = gameLink.locator("..");
  const cardShadow = () => card.evaluate((element) => getComputedStyle(element).boxShadow);
  const unfocused = await cardShadow();

  await seasonLink(page).focus();
  expect(await cardShadow()).toBe(unfocused);

  await gameLink.focus();
  expect(await cardShadow()).not.toBe(unfocused);
});
