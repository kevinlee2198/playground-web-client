import { CreateGameDocument } from "@/features/game-page/game-lifecycle.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import type { Page } from "@playwright/test";
import { expectToKeepFocus } from "../fixtures/focus";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { test, expect } from "../fixtures/test-fixtures";

async function choose(page: Page, placeholder: string, option: string) {
  await page.getByPlaceholder(placeholder).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

test.describe("Create Game Page", () => {
  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/game");
  });

  test("[CRITICAL] authenticated: renders Create Game heading", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Create Game" }),
    ).toBeVisible();
  });

  test("authenticated: back button is visible", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    const back = authenticatedPage.getByRole("button", {
      name: /back to games/i,
    });
    await expect(back).toBeVisible();
  });

  test("authenticated: form renders with sport type selector", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    await expect(
      authenticatedPage.getByText(/sport/i).first(),
    ).toBeVisible();
  });

  test("authenticated: a keyboard-focused visibility option rings its whole card", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game");
    await authenticatedPage.getByRole("radio", { name: "Public" }).focus();
    await authenticatedPage.keyboard.press("ArrowDown");

    const protectedRadio = authenticatedPage.getByRole("radio", { name: "Protected" });
    await expect(protectedRadio).toBeFocused();
    const card = authenticatedPage.locator("label").filter({ has: protectedRadio });
    await expect(card).toHaveCSS("box-shadow", /0px 0px 0px 3px/);
    await expect(protectedRadio).not.toHaveCSS("box-shadow", /0px 0px 0px 3px/);
  });

  test("authenticated: a changed sport asks for its format and leaves out the old settings", async ({
    authenticatedPage,
    next,
  }) => {
    const sent: CreateGameInput[] = [];
    answerGamePage(next);
    next.onFetch(
      answer(CreateGameDocument, ({ input }) => {
        sent.push(input);
        return {
          data: { createGame: { __typename: "CreateGameResponse" as const, game: { id: "game-1" } } },
        };
      }),
    );
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    await authenticatedPage.goto("/en/game");
    await choose(authenticatedPage, "Select a sport", "Pickleball");
    await choose(authenticatedPage, "Select a format", "Doubles");
    await authenticatedPage.getByRole("button", { name: "Game Rules" }).click();
    await authenticatedPage.getByRole("switch", { name: "Win by Two" }).click();
    await choose(authenticatedPage, "Select a sport", "Volleyball");
    const create = authenticatedPage.getByRole("button", { name: "Create Game" });
    await create.click();

    const complaint = authenticatedPage.getByRole("main").getByRole("alert");
    await expect(complaint).toHaveText("Select a format");
    await expect(authenticatedPage.getByRole("combobox", { name: /^Format/ })).toBeFocused();
    await expect(complaint).toBeInViewport({ ratio: 1 });
    await choose(authenticatedPage, "Select a format", "Beach");
    await expect(complaint).toHaveCount(0);
    await create.click();

    await expect(authenticatedPage).toHaveURL(/\/game\/game-1$/);
    await expect(authenticatedPage.getByRole("button", { name: "Start Game" })).toBeVisible();
    expect(sent.map(({ sport }) => sport)).toEqual([{ volleyball: { format: "BEACH" } }]);
  });

  test("authenticated: the start date is chosen with the arrow keys, into the next month", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/en/game");
    const start = page.getByRole("button", { name: /Start Date/ });
    await expect(start).toContainText(" at ");
    const [shown] = (await page.locator("#localStart-value").innerText()).split(" at ");
    const date = new Date(`${shown} UTC`);
    const marked = () =>
      page.locator(`td[data-day="${date.toISOString().slice(0, 10)}"]`).getByRole("button");

    await start.focus();
    await page.keyboard.press("Enter");
    await expect(marked()).toBeFocused();
    await page.keyboard.press("ArrowRight");
    date.setUTCDate(date.getUTCDate() + 1);
    await expect(marked()).toBeFocused();
    for (let week = 0; week < 5; week++) {
      await page.keyboard.press("ArrowDown");
      date.setUTCDate(date.getUTCDate() + 7);
      await expect(marked()).toBeFocused();
    }
    await page.keyboard.press("Enter");

    await expect(start).toContainText(
      date.toLocaleDateString("en", { dateStyle: "long", timeZone: "UTC" }),
    );
    await expect(marked()).toBeFocused();
  });

  test("authenticated: a wrong number in the folded options is shown where it was typed", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    await authenticatedPage.goto("/en/game");
    await choose(authenticatedPage, "Select a sport", "Baseball");
    const options = authenticatedPage.getByRole("button", { name: "Game Rules" });
    await options.click();
    const innings = authenticatedPage.getByRole("spinbutton", { name: "Number of Innings" });
    await innings.pressSequentially("1e");
    await options.click();
    await expect(innings).toHaveCount(0);
    await authenticatedPage.getByRole("button", { name: "Create Game" }).click();

    await expect(innings).toBeFocused();
    const complaint = authenticatedPage.getByRole("main").getByRole("alert");
    await expect(complaint).toHaveText("Enter a whole number from 1 to 99.");
    await expect(complaint).toBeInViewport({ ratio: 1 });
  });

  test("authenticated: the keyboard stays where the game was sent from, and nothing is sent twice", async ({
    authenticatedPage: page,
    next,
  }) => {
    let requests = 0;
    let answered = Promise.withResolvers<Response>();
    next.onFetch(
      answer(CreateGameDocument, () => {
        requests += 1;
        return answered.promise;
      }),
    );
    await page.route("**/api/geocode/search?*", (route) =>
      route.fulfill({ json: { suggestions: [] } }),
    );
    await page.goto("/en/game");
    await choose(page, "Select a sport", "Baseball");
    const where = page.getByRole("combobox", { name: "Where?" });
    await where.pressSequentially("Riverside");
    await where.press("Enter");
    await page.getByRole("button", { name: "Game Rules" }).click();
    const create = page.getByRole("button", { name: "Create Game" });

    const places = [
      page.getByRole("combobox", { name: /^Sport/ }),
      where,
      page.getByRole("textbox", { name: "Court or field" }),
      page.getByRole("spinbutton", { name: "Number of Innings" }),
      page.locator("button[type=submit]").filter({ hasText: /^(Create Game|Saving…)$/ }),
    ];
    for (const [sentBefore, place] of places.entries()) {
      answered = Promise.withResolvers<Response>();
      await place.press("Enter");
      await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
      await expectToKeepFocus(place);
      await page.keyboard.press("Enter");
      answered.resolve(new Response(null, { status: 500 }));
      await expect(create).toBeEnabled();
      await expect(place).toBeFocused();
      expect(requests).toBe(sentBefore + 1);
    }
  });

  test("authenticated: on a phone, typed words stay in reach below the found places, and the court is next", async ({
    authenticatedPage: page,
    next,
  }) => {
    const sent: CreateGameInput[] = [];
    answerGamePage(next, {
      place: { name: "Mike's garage", address: null, coordinates: null },
      court: "Side door",
    });
    next.onFetch(
      answer(CreateGameDocument, ({ input }) => {
        sent.push(input);
        return {
          data: { createGame: { __typename: "CreateGameResponse" as const, game: { id: "game-1" } } },
        };
      }),
    );
    await page.route("**/api/geocode/search?*", (route) =>
      route.fulfill({
        json: {
          suggestions: Array.from({ length: 5 }, (_, index) => ({
            id: `garage-${index}`,
            displayName: `${index} Garage Road, a rather long street name, Test City, TS, US`,
            address: { street: `${index} Garage Road`, city: "Test City", state: "TS", country: "US" },
            coordinates: { latitude: 40, longitude: -70 },
          })),
        },
      }),
    );
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/en/game");
    await choose(page, "Select a sport", "Baseball");
    const where = page.getByRole("combobox", { name: "Where?" });
    await where.pressSequentially("Mike's garage");
    const asTyped = page.getByRole("option", { name: "Use “Mike's garage” as typed" });
    await expect(page.getByRole("option")).toHaveCount(6);
    await expect(asTyped).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await expect(asTyped).toHaveCount(0);
    await expect(where).toHaveValue("Mike's garage");
    await expect(page.getByText(/^Pick the park or an address/)).toBeVisible();

    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    const court = page.getByRole("textbox", { name: "Court or field" });
    await expect(court).toBeFocused();
    await court.pressSequentially("Side door");
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth),
    ).toBe(0);
    await page.getByRole("button", { name: "Create Game" }).click();

    await expect(page).toHaveURL(/\/game\/game-1$/);
    await expect(page.getByText("Mike's garage · Side door")).toBeVisible();
    expect(sent.map(({ place, court }) => ({ place, court }))).toEqual([
      { place: { own: { name: "Mike's garage" } }, court: "Side door" },
    ]);
  });

  test.describe("in another time zone than the server's", () => {
    test.use({ timezoneId: "Pacific/Kiritimati" });

    test("authenticated: the start time is shown as it was typed", async ({
      authenticatedPage: page,
      next,
    }) => {
      const sent: CreateGameInput[] = [];
      answerGamePage(next);
      next.onFetch(
        answer(CreateGameDocument, ({ input }) => {
          sent.push(input);
          return {
            data: { createGame: { __typename: "CreateGameResponse" as const, game: { id: "game-1" } } },
          };
        }),
      );
      await page.goto("/en/game");
      await choose(page, "Select a sport", "Baseball");
      const start = page.getByRole("button", { name: /Start Date/ });
      await start.click();
      await page.getByLabel("Start Time").fill("18:00");

      const { shown, sentDay } = await page.evaluate(() => {
        const now = new Date();
        return {
          shown: now.toLocaleDateString("en", { year: "numeric", month: "long", day: "numeric" }),
          sentDay: now.toLocaleDateString("sv"),
        };
      });
      await expect(start).toContainText(`${shown} at 6:00 PM`);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Create Game" }).click();

      await expect(page).toHaveURL(/\/game\/game-1$/);
      await expect(page.getByRole("button", { name: "Start Game" })).toBeVisible();
      expect(sent).toEqual([
        expect.objectContaining({
          localStart: `${sentDay}T18:00`,
          timeZone: "Pacific/Kiritimati",
          sport: { baseball: {} },
        }),
      ]);
    });
  });

  test("authenticated: rules chosen with the keyboard on a phone are said on the game's page", async ({
    authenticatedPage: page,
    next,
  }) => {
    const sent: CreateGameInput[] = [];
    answerGamePage(next, {
      sportType: "PICKLEBALL",
      metadata: {
        __typename: "PickleballGameMetadata",
        pickleballFormat: "DOUBLES",
        pickleballBestOf: 3,
        pointsPerGame: null,
        scoringType: null,
        winByTwo: true,
      },
    });
    next.onFetch(
      answer(CreateGameDocument, ({ input }) => {
        sent.push(input);
        return {
          data: { createGame: { __typename: "CreateGameResponse" as const, game: { id: "game-1" } } },
        };
      }),
    );
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/en/game");
    await choose(page, "Select a sport", "Pickleball");
    await choose(page, "Select a format", "Doubles");
    await page.getByRole("button", { name: "Game Rules" }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    const bestOf = page.getByRole("combobox", { name: "Best Of" });
    await expect(bestOf).toBeFocused();
    await expect(bestOf).toContainText("Not set");
    await page.keyboard.press("ArrowDown");
    const notSet = page.getByRole("option", { name: "Not set" });
    await expect(notSet).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("option", { name: "3" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(bestOf).toBeFocused();
    await expect(bestOf).toContainText("3");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "Points Per Game" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "Scoring Type" })).toBeFocused();
    await page.keyboard.press("Tab");
    const winByTwo = page.getByRole("switch", { name: "Win by Two" });
    await expect(winByTwo).toBeFocused();
    await page.keyboard.press("Space");
    await expect(winByTwo).toBeChecked();
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth),
    ).toBe(0);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/game\/game-1$/);
    await expect(
      page.getByRole("list", { name: "Game Rules" }).getByRole("listitem"),
    ).toHaveText([/^Best of 3 games/, "Win by 2"]);
    expect(sent.map(({ sport }) => sport)).toEqual([
      { pickleball: { format: "DOUBLES", bestOf: 3, winByTwo: true } },
    ]);
  });
});
