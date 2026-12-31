import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { ViewerIdDocument } from "@/components/auth/viewer-id.generated";
import { LogGameDocument } from "@/features/game-page/game-lifecycle.generated";
import { SearchUsersDocument } from "@/features/search/reads/search-users.generated";
import type { LogGameInput } from "@/graphql/inputs.generated";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerGroupsToAddTo } from "../fixtures/group-answers";
import { MADE_UP_TOKEN, mockLoggedGame } from "../fixtures/mock-data/games";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { openWithoutSession } from "../fixtures/sign-in-state";
import { expect, test } from "../fixtures/test-fixtures";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";
import { answerViewer } from "../fixtures/viewer-answers";

const ADDRESS = "/en/game/played";
const priya = mockFoundUser({
  id: "priya-id",
  username: "priya",
  firstName: "Priya",
  lastName: "Shah",
  displayName: "Priya Shah",
});

function answerSearch(next: NextFixture) {
  next.onFetch(
    answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([priya]) } })),
  );
}

async function choose(page: Page, placeholder: string, option: string) {
  await page.getByPlaceholder(placeholder).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const side = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const search = (page: Page, on: string) => side(page, on).getByLabel("Add Players");

test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
  unauthenticatedPage,
}) => {
  await openWithoutSession(unauthenticatedPage, ADDRESS);
});

test("the keyboard goes from planning a game to adding a played one, and back", async ({
  authenticatedPage: page,
  next,
}) => {
  answerViewer(next);
  answerGroupsToAddTo(next, []);
  await page.goto("/en/game");
  const ways = page.getByRole("navigation", { name: "Plan or add a game" });
  const plan = ways.getByRole("link", { name: "Plan a game" });
  const add = ways.getByRole("link", { name: "Add a played game" });
  await expect(plan).toHaveAttribute("aria-current", "page");

  await plan.focus();
  await page.keyboard.press("Tab");
  await expect(add).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/game\/played$/);
  await expect(add).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("group", { name: "Who played?" })).toBeVisible();

  await plan.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en\/game$/);
  await expect(page.getByRole("button", { name: /^Start Date/ })).toBeVisible();
});

test("the planning form makes room at once, so that nothing is entered in it by mistake", async ({
  authenticatedPage: page,
  next,
}) => {
  const answered = Promise.withResolvers<void>();
  next.onFetch(
    answer(ViewerIdDocument, async () => {
      await answered.promise;
      return { data: { me: { id: TEST_BACKEND_USER_ID } } };
    }),
  );
  answerGroupsToAddTo(next, []);
  await page.goto("/en/game");
  await expect(page.getByPlaceholder("Select a sport")).toBeVisible();
  await page.getByRole("link", { name: "Add a played game" }).click();

  await expect(page.getByPlaceholder("Select a sport")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add a played game" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  answered.resolve();
  await expect(page.getByRole("group", { name: "Who played?" })).toBeVisible();
});

test("a 5v5 game with an account and a typed name is saved, and opens with its link", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: LogGameInput[] = [];
  answerSearch(next);
  answerGamePage(next, mockLoggedGame());
  next.onFetch(
    answer(LogGameDocument, ({ input }) => {
      sent.push(input);
      const game = { id: "game-logged-1", shareToken: MADE_UP_TOKEN };
      return { data: { logGame: { __typename: "LogGameResponse" as const, game } } };
    }),
  );
  await page.goto(ADDRESS);
  await choose(page, "Select a sport", "Basketball");
  await choose(page, "Select a format", "5v5");

  await search(page, "Team 1").fill("Priya");
  await side(page, "Team 1").getByRole("button", { name: /^Priya Shah/ }).click();
  await expect(search(page, "Team 1")).toBeFocused();
  await search(page, "Team 2").fill("Jamie");
  await expect(side(page, "Team 2").getByRole("button", { name: "Add “Jamie”" })).toBeVisible();
  await page.keyboard.press("Enter");
  await side(page, "Team 2").getByRole("button", { name: "Add “Jamie”" }).click();
  await expect(side(page, "Team 2").getByRole("button", { name: "Remove Jamie" })).toBeVisible();
  expect(sent, "Enter in the search box should not save").toEqual([]);

  await page.getByRole("spinbutton", { name: "You & Priya Shah" }).fill("21");
  await page.getByRole("spinbutton", { name: "Jamie" }).fill("18");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page).toHaveURL(
    ({ pathname, searchParams }) =>
      pathname === "/en/game/game-logged-1" && searchParams.get("token") === MADE_UP_TOKEN,
  );
  await expect(page.getByText("Alice Example vs Bob Example")).toBeVisible();
  expect(sent.map(({ sides }) => sides)).toEqual([
    [
      {
        athletes: [{ userId: expect.any(String) }, { userId: "priya-id" }],
        score: { points: 21 },
      },
      { athletes: [{ newGuestName: "Jamie" }], score: { points: 18 } },
    ],
  ]);
});

test("today is chosen, and tomorrow cannot be", async ({ authenticatedPage: page, next }) => {
  answerViewer(next);
  await page.goto(ADDRESS);
  const days = await page.evaluate(() => {
    const day = new Date();
    const today = day.toLocaleDateString("sv");
    day.setDate(day.getDate() + 1);
    return { today, tomorrow: day.toLocaleDateString("sv") };
  });
  await page.getByRole("button", { name: /^When did you play\?/ }).click();
  const inCalendar = (day: string) => page.locator(`[data-day="${day}"]`).getByRole("button");

  await expect(inCalendar(days.today)).toBeFocused();
  await expect(inCalendar(days.tomorrow).and(page.locator(":enabled"))).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Go to the Next Month" })).toBeDisabled();
});

test.describe("on a 320px-wide phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("long names and a row of sets do not make the page scroll sideways", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerViewer(next);
    answerSearch(next);
    await page.goto(ADDRESS);
    await choose(page, "Select a sport", "Tennis");
    await choose(page, "Select a format", "Doubles");
    const longName = "Wolfeschlegelsteinhausenbergerdorff-Featherstone";
    await search(page, "Team 2").fill(longName);
    const add = side(page, "Team 2").getByRole("button", { name: `Add “${longName}”` });
    await expect(add).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
    await add.click();
    await page.getByRole("spinbutton", { name: `${longName}, Set 1` }).fill("6");

    expect(await scrollsSideways(page)).toBe(false);
  });
});
