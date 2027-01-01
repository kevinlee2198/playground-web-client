import { expect, test, type Page } from "@playwright/test";
import { GameEventsDocument } from "@/features/game-page/game-events.generated";
import { as } from "../helpers/data";
import { openLive } from "../helpers/live";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

function tomorrowInTheBrowser(page: Page) {
  return page.evaluate(() => {
    const evening = new Date();
    evening.setDate(evening.getDate() + 1);
    evening.setHours(20, 0, 0, 0);
    const zoneLetters = (timeZone?: string) =>
      evening.toLocaleTimeString("en-US", { timeZone, timeZoneName: "short" }).split(" ").at(-1);
    return {
      date: evening.toLocaleDateString("sv"),
      day: evening.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
      shortDay: evening.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      pacific: zoneLetters(),
      eastern: zoneLetters("America/New_York"),
    };
  });
}

test("a game's time is the time at its place, whoever reads it", async ({
  page: annsPage,
  browser,
}) => {
  const ann = await makePerson("Ann");
  const main = annsPage.locator("#main-content");
  const annsTime = main.locator(":has(> time)");
  await using newYorkPage = await browser.newPage({ timezoneId: "America/New_York" });

  await annsPage.goto("/en/games");
  await signIn(annsPage, ann);
  await main.getByRole("link", { name: "Create Game" }).click();
  await annsPage.getByPlaceholder("Select a sport").click();
  await annsPage.getByRole("option", { name: "Baseball", exact: true }).click();
  await annsPage.getByRole("button", { name: /^Start Date/ }).click();
  const tomorrow = await tomorrowInTheBrowser(annsPage);
  if (tomorrow.date.endsWith("-01")) {
    await annsPage.getByRole("button", { name: "Go to the Next Month" }).click();
  }
  await annsPage.locator(`[data-day="${tomorrow.date}"]`).getByRole("button").click();
  await annsPage.getByLabel("Start Time").fill("20:00");
  await annsPage.keyboard.press("Escape");
  await main.getByRole("combobox", { name: "Where?" }).fill("Mike's garage");
  await main.getByRole("textbox", { name: "Court or field" }).fill("Side door");
  await main.getByRole("button", { name: "Create Game" }).click();
  await expect(annsPage).toHaveURL(/\/en\/game\/\d+$/);
  const { pathname: gamePath } = new URL(annsPage.url());
  const herTime = `${tomorrow.day}, 8:00 PM ${tomorrow.pacific}`;
  await expect(annsTime).toHaveText(herTime);
  await expect(main.getByText("Mike's garage · Side door")).toBeVisible();

  const gameId = gamePath.split("/").at(-1)!;
  const sides = [await as(ann).addTeam(gameId), await as(ann).addTeam(gameId)];
  const matchup = `${sides[0].name} vs ${sides[1].name}`;
  await openLive(annsPage, gamePath, GameEventsDocument);
  await expect(main.getByText(matchup)).toBeVisible();
  await expect(annsTime, "the time should stay the same after loading again").toHaveText(herTime);

  await annsPage.getByRole("link", { name: "Games", exact: true }).click();
  await annsPage
    .getByRole("tablist")
    .filter({ hasText: "All Games" })
    .getByRole("tab", { name: "My Games" })
    .click();
  await expect(
    main.getByRole("link").filter({ hasText: matchup }).locator(":has(> time)"),
  ).toHaveText(`${tomorrow.shortDay} · 8:00 PM`);

  await newYorkPage.goto(gamePath);
  await expect(newYorkPage.locator("#main-content :has(> time)")).toHaveText(
    `${herTime}, 11:00 PM your time`,
  );

  const newYorkGame = await as(ann).makeGame({
    localStart: `${tomorrow.date}T19:00`,
    timeZone: "America/Los_Angeles",
    place: {
      own: {
        name: "Central Park",
        address: { city: "New York", state: "NY", country: "US" },
        coordinates: { latitude: 40.78, longitude: -73.97 },
      },
    },
  });
  await annsPage.goto(`/en/game/${newYorkGame.gameId}`);
  await expect(annsTime).toHaveText(
    `${tomorrow.day}, 7:00 PM ${tomorrow.eastern}, 4:00 PM your time`,
  );
});
