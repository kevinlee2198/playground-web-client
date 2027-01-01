import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { ViewerIdDocument } from "@/components/auth/viewer-id.generated";
import { LogGameDocument } from "@/features/game-page/game-lifecycle.generated";
import { ChosenVenueDocument } from "@/features/game-page/reads/chosen-venue.generated";
import { GroupsToAddToDocument } from "@/features/game-page/reads/groups-to-add-to.generated";
import { GuestsDocument } from "@/features/game-page/reads/guests.generated";
import { SearchUsersDocument } from "@/features/search/reads/search-users.generated";
import type { LogGameInput } from "@/graphql/inputs.generated";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerGroupsToAddTo, answerPlayedInGroup } from "../fixtures/group-answers";
import { belongsToGroup, MADE_UP_TOKEN, mockLoggedGame } from "../fixtures/mock-data/games";
import { mockScoredSides, sundayTennis, tuesdayHoops } from "../fixtures/mock-data/groups";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
import { mockVenue } from "../fixtures/mock-data/venue";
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
  next.onFetch(
    answer(GuestsDocument, ({ search: start }) => {
      const edges = [{ node: { id: "7", displayName: "Jamila" } }].filter(({ node }) =>
        node.displayName.startsWith(start ?? ""),
      );
      const pageInfo = { hasNextPage: false, endCursor: null };
      return { data: { me: { guests: { edges, pageInfo } } } };
    }),
  );
}

function answerSave(next: NextFixture) {
  const sent: LogGameInput[] = [];
  next.onFetch(
    answer(LogGameDocument, ({ input }) => {
      sent.push(input);
      const game = { id: "game-logged-1", shareToken: MADE_UP_TOKEN };
      return { data: { logGame: { __typename: "LogGameResponse" as const, game } } };
    }),
  );
  return sent;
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

test("the form for a played game makes room at once on the way back to planning", async ({
  authenticatedPage: page,
  next,
}) => {
  const answered = Promise.withResolvers<void>();
  answerViewer(next);
  answerGroupsToAddTo(next);
  await page.goto(ADDRESS);
  const played = page.getByRole("group", { name: "Who played?" });
  await expect(played).toBeVisible();
  next.onFetch(
    answer(GroupsToAddToDocument, async () => {
      await answered.promise;
      const pageInfo = { hasNextPage: false, endCursor: null };
      return { data: { myGroups: { edges: [], pageInfo } } };
    }),
  );
  const plan = page.getByRole("link", { name: "Plan a game" });
  await plan.click();

  await expect(played).toHaveCount(0);
  await expect(plan).toHaveAttribute("aria-current", "page");
  answered.resolve();
  await expect(page.getByRole("button", { name: /^Start Date/ })).toBeVisible();
});

test("a 5v5 game with an account and a typed name is saved, and opens with its link", async ({
  authenticatedPage: page,
  next,
}) => {
  answerSearch(next);
  answerGamePage(next, mockLoggedGame());
  const sent = answerSave(next);
  answerGroupsToAddTo(next);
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

const groupPeople = [
  { id: "member-1", name: "Priya Shah", user: { id: "priya-id", username: "priya" } },
  { id: "member-2", name: "Kim" },
  { id: "member-3", name: "Jamie" },
];

test("a member adds a game of their group, with two of its people, and only the group sees it", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroupsToAddTo(next, [tuesdayHoops, sundayTennis]);
  answerPlayedInGroup(next, groupPeople, [{ sides: mockScoredSides }]);
  answerGamePage(
    next,
    mockLoggedGame({ ...belongsToGroup, visibility: "PRIVATE", shareToken: null }),
  );
  const sent: LogGameInput[] = [];
  next.onFetch(
    answer(LogGameDocument, ({ input }) => {
      sent.push(input);
      const game = { id: "game-logged-1", shareToken: null };
      return { data: { logGame: { __typename: "LogGameResponse" as const, game } } };
    }),
  );
  await page.goto(`${ADDRESS}?group=group-1&day=2026-12-29`);
  await expect(page.getByText("Tuesday Hoops has a game that day:")).toBeVisible();
  await expect(page.getByRole("link", { name: "7:00 PM · Reds vs Blues · 21–18" })).toBeVisible();
  await choose(page, "Select a sport", "Baseball");
  await side(page, "Team 1").getByRole("button", { name: /^Priya Shah/ }).click();
  await side(page, "Team 2").getByRole("button", { name: "Kim", exact: true }).click();
  await expect(page.getByText("Who can see this: Only Tuesday Hoops")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page).toHaveURL(/\/en\/game\/game-logged-1$/);
  await expect(
    page.getByRole("main").getByText("Who can see this: Only Tuesday Hoops"),
  ).toBeVisible();
  expect(sent).toEqual([
    expect.objectContaining({
      groupId: "group-1",
      visibility: "PRIVATE",
      sides: [
        { athletes: [{ userId: TEST_BACKEND_USER_ID }, { userId: "priya-id" }] },
        { athletes: [{ memberId: "member-2" }] },
      ],
    }),
  ]);
});

test.describe("a game of the group that is still to come, read in another time zone", () => {
  test.use({ timezoneId: "America/New_York" });

  test("is underlined as one link, the reader's own time too", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerViewer(next);
    answerGroupsToAddTo(next, [tuesdayHoops]);
    answerPlayedInGroup(next, [], [{ gameStatus: "SCHEDULED" }]);
    await page.goto(`${ADDRESS}?group=group-1&day=2026-12-29`);

    await expect(page.getByText("10:00 PM your time")).toHaveCSS(
      "text-decoration-line",
      "underline",
    );
  });
});

test("the keyboard chooses several of the group's people, and keeps its place when the group changes", async ({
  authenticatedPage: page,
  next,
}) => {
  answerViewer(next);
  answerGroupsToAddTo(next, [tuesdayHoops, sundayTennis]);
  answerPlayedInGroup(next, groupPeople);
  await page.goto(`${ADDRESS}?group=group-1`);
  await choose(page, "Select a sport", "Baseball");
  const teamTwo = side(page, "Team 2");
  const nameIn = (name: string) => teamTwo.getByRole("button", { name, exact: true });
  await expect(nameIn("Kim")).toBeVisible();
  await nameIn("Kim").focus();
  await page.keyboard.press("Enter");
  await expect(nameIn("Jamie")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(nameIn("Remove Jamie")).toBeVisible();

  const group = page.getByRole("combobox", { name: "Group" });
  await group.press("Enter");
  await expect(page.getByRole("option", { name: "Tuesday Hoops" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Sunday Tennis" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(group).toContainText("Sunday Tennis");
  await expect(
    page.getByText("No longer chosen, because they are only in Tuesday Hoops: Kim and Jamie"),
  ).toBeVisible();
  await expect(group).toBeFocused();
  await expect(nameIn("Remove Kim")).toHaveCount(0);
  await expect(teamTwo.getByRole("list", { name: "Sunday Tennis" })).toBeVisible();
});

test("the group's people stay in place, so that a double press chooses only one of them", async ({
  authenticatedPage: page,
  next,
}) => {
  answerViewer(next);
  answerGroupsToAddTo(next, [tuesdayHoops]);
  answerPlayedInGroup(next, groupPeople);
  await page.goto(`${ADDRESS}?group=group-1`);
  const teamTwo = side(page, "Team 2");
  await teamTwo.getByRole("button", { name: "Kim", exact: true }).dblclick();

  await expect(teamTwo.getByRole("button", { name: /^Remove / })).toHaveCount(1);
  await expect(teamTwo.getByRole("button", { name: "Remove Kim" })).toBeVisible();
});

test("Enter in the court does not save a game that is not finished", async ({
  authenticatedPage: page,
  next,
}) => {
  next.onFetch(answer(ChosenVenueDocument,() => ({ data: { venue: mockVenue() } })));
  answerGamePage(next, mockLoggedGame());
  const sent = answerSave(next);
  answerGroupsToAddTo(next);
  await page.goto(`${ADDRESS}?venue=9`);
  await choose(page, "Select a sport", "Baseball");
  await page.getByLabel("Court or field").fill("Court 3");
  await page.getByLabel("Court or field").press("Enter");
  await page.getByLabel("Note").fill("Rain in the third.");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.getByText("Alice Example vs Bob Example")).toBeVisible();
  expect(sent.map(({ court, description }) => [court, description])).toEqual([
    ["Court 3", "Rain in the third."],
  ]);
});

test("a planned start that has passed leads to the played form, with what was chosen",async ({
  authenticatedPage: page,
  next,
}) => {
  answerViewer(next);
  answerGroupsToAddTo(next, []);
  await page.goto("/en/game");
  await choose(page, "Select a sport", "Basketball");
  await choose(page, "Select a format", "5v5");
  const start = page.getByRole("button", { name: /^Start Date/ });
  await start.click();
  await page.getByLabel("Start Time").fill("00:00");
  await page.keyboard.press("Escape");
  await expect(start).toBeFocused();
  const day = (await page.locator("#localStart-value").innerText()).split(" at ")[0];
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Add it as a played game" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/en\/game\/played\?day=/);
  await expect(page.getByRole("button", { name: /^When did you play\?/ })).toContainText(day);
  await expect(page.getByPlaceholder("Select a sport")).toHaveValue("Basketball");
  await expect(page.getByPlaceholder("Select a format")).toHaveValue("5v5");
});

test("with the keyboard an earlier name is added and an unfinished time corrected, and the page shows the time at the place", async ({
  authenticatedPage: page,
  next,
}) => {
  answerSearch(next);
  answerGamePage(
    next,
    mockLoggedGame({
      startDay: null,
      startDate: "2026-11-22T18:30:00Z",
      localStart: "2026-11-22T19:30",
      timeZone: "Europe/Berlin",
    }),
  );
  const sent = answerSave(next);
  answerGroupsToAddTo(next);
  await page.goto(`${ADDRESS}?day=2026-11-22`);
  await choose(page, "Select a sport", "Tennis");
  await choose(page, "Select a format", "Singles");

  const time = page.getByLabel("Start Time");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await time.focus();
  await page.keyboard.type("07");
  await search(page, "Side 2").focus();
  await page.keyboard.type("Jam");
  const jamila = side(page, "Side 2").getByRole("button", { name: "Jamila", exact: true });
  await expect(jamila).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(jamila).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Jamila" })).toBeFocused();

  await save.press("Enter");
  await expect(page.getByText("Finish the time or remove it.")).toBeVisible();
  await expect(time).toBeFocused();
  await page.getByRole("button", { name: "Remove the time" }).press("Enter");
  await expect(time).toBeFocused();
  expect(await time.evaluate((box: HTMLInputElement) => box.validity.badInput)).toBe(false);
  await time.fill("19:30");
  await save.press("Enter");

  await expect(page.getByText(/^Played Sunday, Nov 22, 2026.* 7:30 PM/)).toBeVisible();
  expect(sent.map(({ start, sides }) => [start.at, sides[1].athletes])).toEqual([
    ["2026-11-22T19:30", [{ guestId: "7" }]],
  ]);
});

test("a time nobody entered does not look like one", async ({ authenticatedPage: page, next }) => {
  answerViewer(next);
  answerGroupsToAddTo(next);
  await page.goto(ADDRESS);
  await choose(page, "Select a sport", "Baseball");
  const time = page.getByLabel("Start Time");
  const transparent = "rgba(0, 0, 0, 0)";
  await expect(time).toHaveCSS("color", transparent);
  await time.focus();
  await expect(time).not.toHaveCSS("color", transparent);
  await time.fill("12:30");
  await page.getByLabel("Note").focus();

  await expect(time).not.toHaveCSS("color", transparent);
});

test("today is chosen, and tomorrow cannot be",async ({ authenticatedPage: page, next }) => {
  answerViewer(next);
  answerGroupsToAddTo(next);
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
    const longName = "WolfeschlegelsteinhausenbergerdorffFeatherstone";
    answerViewer(next);
    answerSearch(next);
    answerGroupsToAddTo(next, [{ ...tuesdayHoops, name: longName }]);
    answerPlayedInGroup(
      next,
      [{ id: "member-1", name: longName }],
      [{ sides: mockScoredSides.map((scored) => ({ ...scored, name: longName })) }],
    );
    await page.goto(`${ADDRESS}?group=group-1`);
    await expect(page.getByRole("link", { name: `${longName} vs ${longName}` })).toBeVisible();
    await expect(page.getByRole("list", { name: longName })).toHaveCount(2);
    expect(await scrollsSideways(page)).toBe(false);
    await choose(page, "Select a sport", "Tennis");
    await choose(page, "Select a format", "Doubles");
    await search(page, "Team 2").fill(longName);
    const add = side(page, "Team 2").getByRole("button", { name: `Add “${longName}”` });
    await expect(add).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);
    await add.click();
    await page.getByRole("spinbutton", { name: `${longName}, Set 1` }).fill("6");

    expect(await scrollsSideways(page)).toBe(false);
  });
});
