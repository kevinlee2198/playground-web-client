import type { Locator } from "@playwright/test";
import {
  AddAthleteDocument,
  RemoveAthletesDocument,
} from "@/features/game-page/game-participants.generated";
import { GuestsDocument } from "@/features/game-page/reads/guests.generated";
import { SearchUsersDocument } from "@/features/search/reads/search-users.generated";
import type { AddAthleteInput } from "@/graphql/inputs.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import {
  mockAthletes,
  mockGuest,
  mockLoggedGame,
  mockSingles,
  mockTeam,
  mockUserRef,
  nothingAllowed,
  tennisScore,
  type MockGame,
  type MockPerson,
} from "../fixtures/mock-data/games";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";

async function box(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("element has no box");
  return rect;
}

for (const zone of ["Pacific/Kiritimati", "America/Los_Angeles"]) {
  test.describe(`logged game page in ${zone}`, () => {
    test.use({ timezoneId: zone });

    test("shows Played and Recorded by, with no time", async ({
      authenticatedPage,
      next,
    }) => {
      answerGamePage(next, mockLoggedGame());
      await authenticatedPage.goto("/en/game/game-logged-1");

      await expect(
        authenticatedPage.getByText("Played Sunday, Nov 22, 2026"),
      ).toBeVisible();
      await expect(
        authenticatedPage.locator('time[datetime="2026-11-22"]'),
      ).toHaveText("Sunday, Nov 22, 2026");
      await expect(
        authenticatedPage.getByRole("link", { name: "@dev" }),
      ).toHaveAttribute("href", "/en/user/dev");
      await expect(authenticatedPage.locator("main")).not.toContainText(
        /12:00/,
      );
    });
  });
}

test("owner sees the matchup and No score recorded, and can add the score", async ({
  authenticatedPage,
  next,
}) => {
  answerGamePage(next, mockLoggedGame());
  await authenticatedPage.goto("/en/game/game-logged-1");

  await expect(
    authenticatedPage.getByText("Alice Example vs Bob Example"),
  ).toBeVisible();
  await expect(authenticatedPage.getByText("No score recorded")).toBeVisible();
  const addButton = authenticatedPage.getByRole("button", { name: "Add Score" });
  await waitUntilLive(addButton);
  await addButton.click();
  await expect(
    authenticatedPage.getByRole("spinbutton", { name: "Alice Example, Set 1" }),
  ).toBeFocused();
});

test("the note keeps its lines", async ({ authenticatedPage: page, next }) => {
  const note = "Rain in the third.\nWe finished under the bridge.";
  answerGamePage(next, mockLoggedGame({ description: note }));
  await page.goto("/en/game/game-logged-1");

  const shown = page.getByText("Rain in the third.");
  await expect(shown).toBeVisible();
  expect(await shown.innerText()).toBe(note);
});

test("a non-member sees No score recorded",async ({
  authenticatedPage,
  next,
}) => {
  answerGamePage(next, mockLoggedGame(nothingAllowed));
  await authenticatedPage.goto("/en/game/game-logged-1");

  await expect(authenticatedPage.getByText("No score recorded")).toBeVisible();
  await expect(
    authenticatedPage.getByRole("button", { name: "Add Score" }),
  ).toHaveCount(0);
});

const dev = mockUserRef(TEST_BACKEND_USER_ID, "Dev");

function playedByTeams(teamTwo: MockPerson[], overrides: Partial<MockGame> = {}) {
  return mockLoggedGame({
    sportType: "BASKETBALL",
    metadata: { __typename: "BasketballGameMetadata", basketballFormat: "FIVE_ON_FIVE", periods: null },
    sides: [
      mockTeam({ id: "reds", name: "Reds", athletes: mockAthletes(dev) }),
      mockTeam({ id: "blues", name: "Blues", athletes: mockAthletes(...teamTwo) }),
    ],
    ...overrides,
  });
}

test("the organizer adds a forgotten friend with the keyboard, and the team shows them", async ({
  authenticatedPage: page,
  next,
}) => {
  const priya = mockFoundUser({
    id: "priya-id",
    username: "priya",
    firstName: "Priya",
    lastName: "Shah",
    displayName: "Priya Shah",
  });
  const sent: AddAthleteInput[] = [];
  const pageInfo = { hasNextPage: false, endCursor: null };
  answerGamePage(next, playedByTeams([mockGuest("Gus")]));
  next.onFetch(
    answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([priya]) } })),
  );
  next.onFetch(answer(GuestsDocument, () => ({ data: { me: { guests: { edges: [], pageInfo } } } })));
  next.onFetch(
    answer(AddAthleteDocument, ({ input }) => {
      sent.push(input);
      if (sent.length === 1) {
        return { data: { addAthlete: { __typename: "RefusedError" as const, reference: "r-1" } } };
      }
      answerGamePage(
        next,
        playedByTeams([mockGuest("Gus"), mockUserRef("priya-id", "Priya Shah")], { revision: 2 }),
      );
      return { data: { addAthlete: { __typename: "AddAthleteResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-logged-1");
  const opener = page.getByRole("button", { name: "Add somebody to Blues" });
  await waitUntilLive(opener);

  await opener.focus();
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog", { name: "Add somebody to Blues" });
  await expect(picker.getByLabel("Add Players")).toBeFocused();
  await page.keyboard.type("Pri");
  const found = picker.getByRole("button", { name: /^Priya Shah/ });
  await expect(found).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(found).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("That's no longer possible. This page now shows the latest."),
  ).toBeVisible();
  await expect(found).toBeFocused();
  await expect(picker.getByLabel("Add Players")).toHaveValue("Pri");
  await page.keyboard.press("Enter");

  await expect(picker).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(page.getByRole("main").getByRole("link", { name: "Priya Shah" })).toBeVisible();
  expect(sent).toEqual([
    {
      requestId: expect.any(String),
      gameId: "game-logged-1",
      sideId: "blues",
      athlete: { userId: "priya-id" },
    },
    sent[0],
  ]);
});

function singlesWithScore(second: MockPerson | null, overrides: Partial<MockGame> = {}) {
  return mockLoggedGame({
    sides: [
      mockSingles(dev, { id: "side-dev", score: tennisScore(2, [6, 7]) }),
      mockSingles(second, { id: "side-two", score: tennisScore(0, [3, 5]) }),
    ],
    ...overrides,
  });
}

test("the organizer puts a friend in the place somebody left, and the score stays", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: AddAthleteInput[] = [];
  answerGamePage(next, singlesWithScore(null));
  next.onFetch(
    answer(GuestsDocument, () => ({
      data: { me: { guests: { edges: [], pageInfo: { hasNextPage: false, endCursor: null } } } },
    })),
  );
  next.onFetch(answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([]) } })));
  next.onFetch(
    answer(AddAthleteDocument, ({ input }) => {
      sent.push(input);
      if (sent.length === 1) {
        return { data: { addAthlete: { __typename: "RefusedError" as const, reference: "r-1" } } };
      }
      answerGamePage(next, singlesWithScore(mockGuest("Jamie"), { revision: 2 }));
      return { data: { addAthlete: { __typename: "AddAthleteResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-logged-1");
  const main = page.getByRole("main");
  const sets = [main.getByText("6-3", { exact: true }), main.getByText("7-5", { exact: true })];
  for (const set of sets) await expect(set).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove member Athlete" })).toBeVisible();
  const opener = page.getByRole("button", { name: /^Add somebody/ });
  await waitUntilLive(opener);
  await opener.click();
  const picker = page.getByRole("dialog", { name: "Add somebody to Side 2" });
  await picker.getByLabel("Add Players").fill("Jamie");
  const add = picker.getByRole("button", { name: "Add “Jamie”" });
  await add.click();
  await expect(
    page.getByText("That's no longer possible. This page now shows the latest."),
  ).toBeVisible();
  await add.click();

  await expect(picker).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove member Jamie" })).toBeVisible();
  await expect(opener).toHaveCount(0);
  await expect(page.locator("#participants-title")).toBeFocused();
  for (const set of sets) await expect(set).toBeVisible();
  expect(sent).toEqual([
    {
      requestId: expect.any(String),
      gameId: "game-logged-1",
      sideId: "side-two",
      athlete: { guestName: "Jamie" },
    },
    sent[0],
  ]);
});

test.describe("Add somebody for a missing side, on a phone", () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

  test("stands clear of the card above it, and a tap opens the dialog without the phone's keyboard", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, mockLoggedGame({ sides: [mockSingles(dev, { id: "side-dev" })] }));
    await page.goto("/en/game/game-logged-1");
    const opener = page.getByRole("button", { name: "Add somebody", exact: true });
    await waitUntilLive(opener);
    const card = await box(
      page.locator("div.shadow-card", { has: page.getByRole("link", { name: "Dev", exact: true }) }),
    );
    expect((await box(opener)).y - (card.y + card.height)).toBeGreaterThanOrEqual(8);

    await opener.tap();
    const picker = page.getByRole("dialog", { name: "Add somebody" });
    await expect(picker).toBeFocused();
    await picker.getByLabel("Add Players").tap();
    await expect(picker.getByLabel("Add Players")).toBeFocused();
  });
});

test("leaving asks first with the keyboard, also without numbers, and can be cancelled", async ({
  authenticatedPage: page,
  next,
}) => {
  const asPlayer = { ...nothingAllowed, canLeave: true };
  answerGamePage(next, playedByTeams([mockGuest("Gus")], asPlayer));
  next.onFetch(
    answer(RemoveAthletesDocument, () => {
      answerGamePage(next, playedByTeams([], { ...nothingAllowed, revision: 2, sides: [] }));
      return { data: { removeAthletes: { __typename: "RemoveAthletesResponse" as const } } };
    }),
  );
  await page.goto("/en/game/game-logged-1");
  const leave = page.getByRole("button", { name: "Leave Team" });
  await waitUntilLive(leave);
  const question = page.getByRole("alertdialog", { name: "Leave Team" });

  await leave.focus();
  await page.keyboard.press("Enter");
  await expect(question).toHaveAccessibleDescription(
    "This is final: neither you nor the organizer can add you again.",
  );
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
  await expect(leave).toBeFocused();

  await page.keyboard.press("Enter");
  await question.getByRole("button", { name: "Leave Team" }).focus();
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
  await expect(leave).toHaveCount(0);
  await expect(page.getByText("No participants yet")).toBeVisible();
});

test.describe("logged game page on a 320px-wide phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("stacks Played over Recorded by and keeps long names inside the hero", async ({
    authenticatedPage,
    next,
  }) => {
    const username = "u".repeat(255);
    const longName = "Bartholomew".repeat(6);
    answerGamePage(
      next,
      mockLoggedGame({
        recording: {
          recordedBy: {
            id: "user-dev",
            username,
            displayName: "Dev",
            profilePicture: null,
          },
        },
        sides: [
          mockSingles(mockUserRef("user-long", longName), { id: "side-long" }),
          mockSingles(mockUserRef("user-bob", "Bob Example"), { id: "side-bob" }),
        ],
      }),
    );
    await authenticatedPage.goto("/en/game/game-logged-1");

    const time = authenticatedPage.locator('time[datetime="2026-11-22"]');
    const hero = authenticatedPage.locator("section", { has: time });
    const played = hero.getByText("Played Sunday, Nov 22, 2026");
    const recordedBy = hero.getByText(`Recorded by @${username}`);
    const matchup = hero.getByText(`${longName} vs Bob Example`, { exact: true });
    await expect(played).toBeVisible();
    await expect(recordedBy).toBeVisible();
    await expect(matchup).toBeVisible();
    await expect(hero.locator("p", { has: time }).getByText("·", { exact: true })).toBeHidden();

    const heroBox = await box(hero);
    const playedBox = await box(played);
    const timeBox = await box(time);
    const recordedByBox = await box(recordedBy);
    expect(Math.abs(timeBox.y - playedBox.y)).toBeLessThan(8);
    expect(recordedByBox.y).toBeGreaterThanOrEqual(playedBox.y + playedBox.height - 1);
    for (const inner of [recordedByBox, await box(matchup)]) {
      expect(inner.x).toBeGreaterThanOrEqual(heroBox.x);
      expect(inner.x + inner.width).toBeLessThanOrEqual(heroBox.x + heroBox.width);
    }
  });
});
