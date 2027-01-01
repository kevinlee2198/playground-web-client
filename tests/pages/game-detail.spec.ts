import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  DeleteGameDocument,
  EndGameDocument,
  FinalizeGameResultsDocument,
  StartGameDocument,
  UpdateGameDocument,
} from "@/features/game-page/game-lifecycle.generated";
import { GamePageDocument } from "@/features/game-page/game-page.generated";
import {
  AddAthleteDocument,
  AddSideDocument,
  MoveAthleteDocument,
  RemoveAthletesDocument,
  RemoveSideDocument,
} from "@/features/game-page/game-participants.generated";
import { SaveGameScoreDocument } from "@/features/game-page/game-score.generated";
import type {
  GameStatus,
  GameVisibility,
  SportType,
} from "@/graphql/enums.generated";
import { CurrentUserDocument } from "@/components/auth/reads/current-user.generated";
import { GameMembersDocument } from "@/features/game-page/reads/game-members.generated";
import { SearchUsersDocument } from "@/features/search/reads/search-users.generated";
import type { GameMetadataFragment, SideScoreFragment } from "@/graphql/game.generated";
import type { SaveGameScoreInput, UpdateGameInput } from "@/graphql/inputs.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { NOT_AVAILABLE, openWithoutSession } from "../fixtures/sign-in-state";
import { expectToKeepFocus } from "../fixtures/focus";
import { waitUntilLive } from "../fixtures/live-control";
import {
  answerGamePage,
  answerMissingGamePage,
  answerVisitedGamePage,
  answerVisitedMissingGamePage,
  withStats,
} from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { answerViewer } from "../fixtures/viewer-answers";
import { mockCurrentUser } from "../fixtures/mock-data/me";
import { mockVideoMedia } from "../fixtures/mock-data/game-media";
import { mockBasketballStatsRow, mockTennisStatsRow } from "../fixtures/mock-data/game-stats";
import {
  athleteIdOf,
  belongsToGroup,
  mockAnswers,
  mockAskedAthletes,
  mockAthletes,
  mockGame,
  mockGuest,
  mockLoggedGame,
  mockSingles,
  mockTeam,
  mockUserRef,
  nothingAllowed,
  pointsScore,
  startInNewYork,
  tennisDoubles,
  tennisScore,
  type MockGame,
  type MockSide,
} from "../fixtures/mock-data/games";
import { buildConnection } from "../fixtures/mock-data/connection";
import { TEST_BACKEND_USER_ID } from "../fixtures/test-ids";

const longNamed = mockUserRef(
  "user-long",
  "Bartholomew Maximilian Featherstonehaugh-Cholmondeley-Marjoribanks",
);

const scoredTeams = [
  mockTeam({
    id: "p1",
    name: "Team A",
    score: pointsScore(45),
  }),
  mockTeam({
    id: "p2",
    name: "Team B",
    score: pointsScore(38),
  }),
];

const rosteredGame: Partial<MockGame> = {
  gameStatus: "COMPLETE",
  sides: [
    mockTeam({
      id: "p1",
      name: "Team A",
      athletes: mockAthletes(mockUserRef("user-alice", "Alice Example")),
      score: pointsScore(45),
    }),
    mockTeam({
      id: "p2",
      name: "Team B",
      score: pointsScore(38),
    }),
  ],
};

function retryOfRead(stats: Locator) {
  return stats.getByRole("alert").locator("xpath=following-sibling::button");
}

async function openGameMenu(page: Page) {
  const menuButton = page.getByRole("button", { name: /more options/i });
  await waitUntilLive(menuButton);
  await menuButton.click();
}

async function openScoreForm(page: Page) {
  const editButton = page.getByRole("button", { name: /^Change (Score|Result)$/ });
  await waitUntilLive(editButton);
  await editButton.click();
}

async function expectNoSidewaysScroll(box: Locator) {
  expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
}

test.describe("Game Detail Page", () => {
  test("[CRITICAL] unauthenticated: asks to sign in for a private game, at the same address", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerVisitedGamePage(next, { visibility: "PRIVATE" });
    await openWithoutSession(unauthenticatedPage, "/en/game/game-1", NOT_AVAILABLE);
    await expect(unauthenticatedPage).toHaveTitle("Playground");
  });

  test("[CRITICAL] unauthenticated: asks to sign in for a missing game in the same way", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerVisitedMissingGamePage(next);
    await openWithoutSession(unauthenticatedPage, "/en/game/nonexistent", NOT_AVAILABLE);
    await expect(unauthenticatedPage).toHaveTitle("Playground");
  });

  test("[CRITICAL] authenticated: renders game hero", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next);
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByLabel(/basketball/i).first(),
    ).toBeVisible();
  });

  test("[CRITICAL] authenticated: game not found shows error", async ({
    authenticatedPage,
    next,
  }) => {
    answerMissingGamePage(next);
    await authenticatedPage.goto("/en/game/nonexistent");
    await expect(authenticatedPage.getByRole("heading", { name: NOT_AVAILABLE })).toBeVisible();
  });

  test("a game that could not be loaded offers to try again, and loads", async ({
    authenticatedPage,
    next,
  }) => {
    const game = withStats(mockGame(), {});
    answerViewer(next);
    let backendDown = true;
    next.onFetch(
      answer(GamePageDocument, () =>
        backendDown
          ? {
              data: { game: null },
              errors: [
                {
                  message: "No game",
                  locations: [],
                  path: ["game"],
                  extensions: { classification: "INTERNAL_ERROR" },
                },
              ],
            }
          : { data: { game } },
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    const failure = authenticatedPage.getByRole("heading", { name: "This page couldn't load." });
    await expect(failure).toBeVisible();
    await expect(authenticatedPage.getByText(NOT_AVAILABLE)).toHaveCount(0);

    backendDown = false;
    await authenticatedPage.getByRole("button", { name: "Try again" }).click();

    await expect(authenticatedPage.getByText("Test City, TS, US").first()).toBeVisible();
    await expect(failure).toHaveCount(0);
  });

  test("authenticated: the place of a game is displayed", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next);
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("Test City, TS, US").first(),
    ).toBeVisible();
  });

  test.describe("to a reader in Los Angeles", () => {
    const plannedInNewYork = {
      ...startInNewYork("2027-03-04T23:00:00Z"),
      gameStatus: "SCHEDULED",
    } satisfies Partial<MockGame>;

    test.use({ timezoneId: "America/Los_Angeles" });

    test("a planned game shows the time at the place, then the reader's own", async ({
      authenticatedPage,
      next,
    }) => {
      answerGamePage(next, plannedInNewYork);
      await authenticatedPage.goto("/en/game/game-1");
      await expect(authenticatedPage.getByRole("main")).toContainText(
        /Thursday, Mar 4, 2027, 6:00\sPM EST, 3:00\sPM your time/,
      );
    });

    test.describe("before the browser runs the page", () => {
      test.use({ javaScriptEnabled: false });

      test("only the time at the place is there", async ({ authenticatedPage, next }) => {
        answerGamePage(next, plannedInNewYork);
        await authenticatedPage.goto("/en/game/game-1");
        await expect(authenticatedPage.locator("time")).toHaveText(/6:00\sPM EST$/);
        await expect(authenticatedPage.getByText("your time")).toHaveCount(0);
      });
    });
  });

  test("authenticated: participants section renders", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next);
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Participants" }),
    ).toBeVisible();
  });

  test("authenticated: completed basketball game renders with Final status", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "COMPLETE",
      sides: scoredTeams,
    });
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("Final", { exact: true }),
    ).toBeVisible();
  });

  test("authenticated: stats that fail to load leave the rest of the game and offer another try", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, rosteredGame, null);
    await authenticatedPage.goto("/en/game/game-1");

    const main = authenticatedPage.getByRole("main");
    const stats = main.getByRole("region", { name: "Stats", exact: true });
    await expect(main.getByText("Final", { exact: true })).toBeVisible();
    await expect(stats.getByRole("alert")).toHaveText("Something went wrong");

    const retry = retryOfRead(stats);
    await waitUntilLive(retry);
    const alerts = await stats.evaluateHandle((section) => {
      const seen: (string | null | undefined)[] = [];
      new MutationObserver(() => {
        seen.push(section.querySelector("[role='alert']")?.textContent);
      }).observe(section, { subtree: true, childList: true });
      return seen;
    });
    answerGamePage(next, rosteredGame);
    await retry.click();

    await expect(stats.getByRole("button", { name: /Team A/ })).toBeVisible();
    await expect(stats.getByRole("alert")).toHaveCount(0);
    await expect(stats).toBeFocused();
    expect(await alerts.jsonValue()).not.toContain("Something went wrong");
  });

  test("stats: Try again does not wait for the current user", async ({ authenticatedPage, next }) => {
    const release = Promise.withResolvers<void>();
    next.onFetch(
      answer(CurrentUserDocument, async () => {
        await release.promise;
        return { data: { me: mockCurrentUser() } };
      }),
    );
    const address = /\/api\/read\/current-user/;
    const request = authenticatedPage.waitForRequest(address);
    const response = authenticatedPage.waitForResponse(address);
    answerGamePage(next, rosteredGame, null);
    await authenticatedPage.goto("/en/game/game-1");
    const stats = authenticatedPage
      .getByRole("main")
      .getByRole("region", { name: "Stats", exact: true });
    await expect(stats.getByRole("alert")).toBeVisible();
    await request;

    const retry = retryOfRead(stats);
    await waitUntilLive(retry);
    answerGamePage(next, rosteredGame);
    await retry.click();

    await expect(stats.getByRole("button", { name: /Team A/ })).toBeVisible();
    release.resolve();
    await (await response).finished();
  });

  test("authenticated: a retry that finds no stats says so where the keyboard is", async ({
    authenticatedPage,
    next,
  }) => {
    const game: Partial<MockGame> = {
      gameStatus: "COMPLETE",
      sides: scoredTeams,
      ...nothingAllowed,
    };
    answerGamePage(next, game, null);
    await authenticatedPage.goto("/en/game/game-1");
    const main = authenticatedPage.getByRole("main");
    const retry = main.getByRole("button", { name: "Try again" });
    await waitUntilLive(retry);

    answerGamePage(next, game);
    await retry.click();

    await expect(retry).toHaveCount(0);
    const stats = main.getByRole("region", { name: "Stats", exact: true });
    await expect(stats).toBeFocused();
    await expect(stats.getByText("No stats yet")).toBeVisible();
  });

  test("authenticated: the page's headings never skip a level", async ({
    authenticatedPage,
    next,
  }) => {
    const alice = mockUserRef("user-alice", "Alice Example");
    answerGamePage(next, {
      sportType: "BASEBALL",
      gameStatus: "COMPLETE",
      sides: [mockTeam({ id: "p1", name: "Team A", athletes: mockAthletes(alice) })],
      media: buildConnection([mockVideoMedia()]),
    });
    await authenticatedPage.goto("/en/game/game-1");
    await expect(authenticatedPage.getByRole("heading", { name: "Fielding" })).toBeVisible();

    const headings = await authenticatedPage
      .getByRole("heading")
      .evaluateAll((all) =>
        all.map((heading) => ({
          level: Number(heading.tagName.slice(1)),
          text: heading.textContent,
        })),
      );

    expect(headings).toEqual(
      expect.arrayContaining([
        { level: 2, text: "Participants" },
        { level: 2, text: "Photos & Videos" },
        { level: 2, text: "Stats" },
        { level: 3, text: "Batting" },
      ]),
    );
    const skipped = headings.filter(
      ({ level }, index) => level > (headings[index - 1]?.level ?? 0) + 1,
    );
    expect(skipped).toEqual([]);
  });

  for (const gameStatus of ["SCHEDULED", "CANCELLED"] as const) {
    test(`authenticated: a ${gameStatus} game with stats shows them to someone watching`, async ({
      authenticatedPage,
      next,
    }) => {
      const alice = mockUserRef("user-alice", "Alice Example");
      answerGamePage(
        next,
        {
          gameStatus,
          sides: [
            mockTeam({ id: "p1", name: "Team A", athletes: mockAthletes(alice) }),
            mockTeam({ id: "p2", name: "Team B" }),
          ],
          ...nothingAllowed,
        },
        { BASKETBALL: [mockBasketballStatsRow({ athlete: { id: athleteIdOf(alice) }, points: 12 })] },
      );
      await authenticatedPage.goto("/en/game/game-1");

      const stats = authenticatedPage.getByRole("region", { name: "Stats", exact: true });
      const team = stats.getByRole("button", { name: /Team A/ });
      await expect(team).toHaveAttribute("aria-expanded", "false");
      await waitUntilLive(team);
      await team.click();
      await expect(stats.getByRole("rowheader", { name: "Alice Example" })).toBeVisible();
    });
  }

  for (const { what, game } of [
    {
      what: "a team",
      game: {
        sides: [mockTeam({ name: "Home", athletes: mockAthletes(longNamed) })],
      },
    },
    {
      what: "a singles game",
      game: mockLoggedGame({
        id: "game-1",
        sides: [
          mockSingles(longNamed, { id: "side-1" }),
          mockSingles(mockUserRef("user-bob", "Bob"), { id: "side-2" }),
        ],
      }),
    },
  ]) {
    test(`authenticated: a very long athlete name in ${what} does not widen a narrow page`, async ({
      authenticatedPage: page,
      next,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      answerGamePage(next, game);
      await page.goto("/en/game/game-1");

      const athlete = page.getByRole("main").getByRole("link", { name: longNamed.displayName });
      await expect(athlete).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThan(1);
      const isShortened = await athlete.evaluate((link) => {
        const clipped = link.closest(".truncate")!;
        return clipped.scrollWidth > clipped.clientWidth;
      });
      expect(isShortened).toBe(true);
    });
  }

  test("authenticated: a status and visibility the app does not know show no message key", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "POSTPONED" as GameStatus,
      visibility: "SECRET" as GameVisibility,
      sides: scoredTeams,
    });
    await authenticatedPage.goto("/en/game/game-1");
    const main = authenticatedPage.getByRole("main");
    await expect(main.getByText("Team A").first()).toBeVisible();
    await expect(main).not.toContainText(/POSTPONED|SECRET/);
    await expect(main.getByLabel(/POSTPONED/)).toHaveCount(0);
  });

  test("authenticated: a sport the app does not know shows the matchup and no enum value", async ({
    authenticatedPage,
    next,
  }) => {
    const score = { __typename: "CricketScore" } as unknown as SideScoreFragment;
    answerGamePage(next, {
      sportType: "CRICKET" as SportType,
      metadata: { __typename: "CricketGameMetadata" } as unknown as GameMetadataFragment,
      gameStatus: "COMPLETE",
      sides: [
        mockTeam({ id: "p1", name: "Team A", score }),
        mockTeam({ id: "p2", name: "Team B", score }),
      ],
    });
    await authenticatedPage.goto("/en/game/game-1");
    const main = authenticatedPage.getByRole("main");
    await expect(main.getByText("Team A vs Team B")).toBeVisible();
    await expect(main).not.toContainText("CRICKET");
    await expect(authenticatedPage).toHaveTitle("Game Details");
  });

  test("authenticated: owner sees Close for Players for a finished game", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "COMPLETE",
    });
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /close for players/i }),
    ).toBeVisible();
  });

  test("authenticated: owner sees Open for Players for a closed game", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "COMPLETE",
      canUnfinalizeResults: true,
    });
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /open for players/i }),
    ).toBeVisible();
  });

  test("authenticated: Close for Players hidden for scheduled game", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "SCHEDULED",
    });
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /close for players/i }),
    ).not.toBeVisible();
  });

  test("authenticated: edit dialog shows stat entry mode radio group", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      statEntryMode: "OPEN",
    });
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await authenticatedPage.getByRole("menuitem", { name: /edit game/i }).click();
    await expect(
      authenticatedPage.getByText(/who can enter stats/i),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("radio", { name: /open/i }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("radio", { name: /self-report/i }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("radio", { name: /manager only/i }),
    ).toBeVisible();
  });

  test("authenticated: saves from an edit dialog taller than the window", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next);
    next.onFetch(
      answer(UpdateGameDocument, () => ({
        data: { updateGame: { __typename: "UpdateGameResponse" as const } },
      })),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await authenticatedPage.getByRole("menuitem", { name: /edit game/i }).click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "Edit Game" });
    await dialog.getByRole("radio", { name: "Only the people in this game" }).click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
  });

  test("authenticated: on a phone the messages about failed saves can all be read and leave the buttons of a tall edit dialog free", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next);
    next.onFetch(answer(UpdateGameDocument, () => new Response(null, { status: 500 })));
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/en/game/game-1");
    await openGameMenu(page);
    await page.getByRole("menuitem", { name: /edit game/i }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Game" });
    const save = dialog.getByRole("button", { name: "Save" });
    await dialog.getByRole("radio", { name: "Only the people in this game" }).click();
    await save.click();

    const messages = page.getByRole("dialog", { name: "Something went wrong. Try again." });
    await expect(messages).toHaveCount(1);
    await save.click();
    await expect(messages).toHaveCount(2);
    await messages.first().hover();
    await expect(messages.first()).toBeInViewport({ ratio: 1 });
    await expect(messages.last()).toBeInViewport({ ratio: 1 });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
  });

  test("authenticated: another day and time are chosen in the edit dialog with the keyboard", async ({
    authenticatedPage: page,
    next,
  }) => {
    const sent: UpdateGameInput[] = [];
    answerGamePage(next, { startDate: "2031-03-04T18:00:00Z" });
    next.onFetch(
      answer(UpdateGameDocument, ({ input }) => {
        sent.push(input);
        return { data: { updateGame: { __typename: "UpdateGameResponse" as const } } };
      }),
    );
    await page.goto("/en/game/game-1");
    await openGameMenu(page);
    await page.getByRole("menuitem", { name: /edit game/i }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Game" });
    const start = dialog.getByRole("button", { name: /Start Date/ });
    await expect(start).toContainText("March 4, 2031 at 1:00 PM");
    // Base UI's menu takes lost focus back until it is gone, which in WebKit can be after the dialog opened.
    await expect(page.getByRole("menu", { includeHidden: true })).toHaveCount(0);
    await expect(start).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /March 4th, 2031/ })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("button", { name: /March 5th, 2031/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(start).toContainText("March 5, 2031 at 1:00 PM");
    const time = page.getByLabel("Start Time");
    await time.fill("14:30");
    await expect(start).toContainText("March 5, 2031 at 2:30 PM");
    await page.keyboard.press("Escape");
    await expect(time).toHaveCount(0);
    await expect(start).toBeFocused();
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect(dialog).toBeHidden();
    expect(sent).toEqual([{ id: "game-1", localStart: "2031-03-05T14:30" }]);
  });

  test("authenticated: a press outside closes the calendar and leaves the edit dialog with what was entered", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next);
    await page.goto("/en/game/game-1");
    await openGameMenu(page);
    await page.getByRole("menuitem", { name: "Edit Game" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Game" });
    const chosen = dialog.getByRole("radio", { name: "Only the people in this game" });
    const start = dialog.getByRole("button", { name: /Start Date/ });
    const time = page.getByLabel("Start Time");
    await chosen.click();

    await start.click();
    await expect(time).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(time).toHaveCount(0);
    await page.mouse.click(5, 5);
    await expect(chosen).toBeChecked();

    await start.click();
    await expect(time).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(time).toHaveCount(0);
    await expect(chosen).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await openGameMenu(page);
    await page.getByRole("menuitem", { name: "Edit Game" }).click();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("authenticated: starting the game does not wait for the list of editors", async ({
    authenticatedPage,
    next,
  }) => {
    const asked = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const answered = Promise.withResolvers<void>();
    answerGamePage(next, { gameStatus: "SCHEDULED", revision: 1 });
    next.onFetch(
      answer(GameMembersDocument, async () => {
        asked.resolve();
        await release.promise;
        answered.resolve();
        return { data: { game: { members: buildConnection([]) } } };
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await authenticatedPage.getByRole("menuitem", { name: "Manage Editors" }).click();
    await asked.promise;
    await authenticatedPage.keyboard.press("Escape");
    await expect(authenticatedPage.getByRole("dialog", { name: "Manage Editors" })).toHaveCount(0);

    answerGamePage(next, { gameStatus: "IN_PROGRESS", revision: 2 });
    next.onFetch(
      answer(StartGameDocument, () => ({
        data: { startGame: { __typename: "StartGameResponse" as const } },
      })),
    );
    await authenticatedPage.getByRole("button", { name: "Start Game" }).click();

    await expect(authenticatedPage.getByRole("button", { name: "End Game" })).toBeVisible();
    release.resolve();
    await answered.promise;
  });

  test("authenticated: a long list of editors leaves the search below it free", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next);
    next.onFetch(
      answer(GameMembersDocument, () => ({
        data: {
          game: {
            members: buildConnection(
              Array.from({ length: 10 }, (_, index) => ({
                id: `member-${index}`,
                user: {
                  ...mockUserRef(`user-${index}`, `Editor ${index}`),
                  firstName: "Editor",
                  lastName: String(index),
                },
                role: "EDITOR" as const,
              })),
            ),
          },
        },
      })),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await openGameMenu(authenticatedPage);
    await authenticatedPage.getByRole("menuitem", { name: "Manage Editors" }).click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "Manage Editors" });
    await expect(dialog.getByText("Editor 0", { exact: true })).toBeVisible();
    const search = dialog.getByRole("textbox");
    await search.click();
    await expect(search).toBeFocused();
  });

  test.describe("a name of one long word on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    const oneLongWord = "W".repeat(50);

    test("authenticated: leaves the button of a confirm question in reach", async ({
      authenticatedPage,
      next,
    }) => {
      answerGamePage(next, { sides: [mockTeam({ name: oneLongWord })] });
      await authenticatedPage.goto("/en/game/game-1");
      const teamOptions = authenticatedPage.getByRole("button", { name: "Team options" });
      await waitUntilLive(teamOptions);
      await teamOptions.click();
      await authenticatedPage.getByRole("menuitem", { name: "Remove Team" }).click();

      const question = authenticatedPage.getByRole("alertdialog", { name: "Remove Team" });
      await expect(question.getByRole("button", { name: "Remove Team" })).toBeInViewport({
        ratio: 1,
      });
      await expectNoSidewaysScroll(question);
    });

    test("authenticated: leaves the buttons of an editor in reach", async ({
      authenticatedPage,
      next,
    }) => {
      answerGamePage(next);
      next.onFetch(
        answer(GameMembersDocument, () => ({
          data: {
            game: {
              members: buildConnection([
                {
                  id: "member-1",
                  user: {
                    ...mockUserRef("user-1", oneLongWord),
                    firstName: null,
                    lastName: null,
                  },
                  role: "EDITOR" as const,
                },
              ]),
            },
          },
        })),
      );
      await authenticatedPage.goto("/en/game/game-1");
      await openGameMenu(authenticatedPage);
      await authenticatedPage.getByRole("menuitem", { name: "Manage Editors" }).click();

      const dialog = authenticatedPage.getByRole("dialog", { name: "Manage Editors" });
      await expect(dialog.getByRole("button", { name: "Remove Editor" })).toBeInViewport({
        ratio: 1,
      });
      await expectNoSidewaysScroll(dialog.locator("[data-slot=scroll-area-viewport]"));
    });

    test("authenticated: leaves the buttons of a person to invite and of a sent invitation in reach", async ({
      authenticatedPage,
      next,
    }) => {
      answerGamePage(next, {
        answers: mockAnswers({ asked: mockAskedAthletes(mockUserRef("user-2", oneLongWord)) }),
      });
      next.onFetch(
        answer(SearchUsersDocument, () => ({
          data: {
            searchUsers: buildConnection([
              {
                ...mockUserRef("user-1", oneLongWord),
                firstName: null,
                lastName: null,
                viewerFollowsUser: false,
                userFollowsViewer: false,
                viewerSentFollowRequest: null,
                canSendMessage: false,
              },
            ]),
          },
        })),
      );
      await authenticatedPage.goto("/en/game/game-1");
      await openGameMenu(authenticatedPage);
      await authenticatedPage.getByRole("menuitem", { name: "Invite Users" }).click();

      const dialog = authenticatedPage.getByRole("dialog", { name: "Invite Users" });
      await expect(dialog.getByRole("button", { name: /^Take back/ })).toBeInViewport({
        ratio: 1,
      });
      await expectNoSidewaysScroll(dialog.locator("[data-slot=scroll-area-viewport]"));
      await dialog.getByRole("textbox").fill("w");
      await dialog.getByRole("button", { name: new RegExp(`^${oneLongWord}`) }).click();
      await expect(dialog.getByRole("button", { name: `Remove ${oneLongWord}` })).toBeInViewport({
        ratio: 1,
      });
      await expectNoSidewaysScroll(dialog);
    });
  });

  test.describe("edit dialog while saving", () => {
    test("authenticated: dims each stat entry card as a whole", async ({
      authenticatedPage,
      next,
    }) => {
      const release = Promise.withResolvers<void>();
      answerGamePage(next, { statEntryMode: "OPEN" });
      next.onFetch(
        answer(UpdateGameDocument, () => ({
          data: {
            updateGame: { __typename: "InputError" as const, reference: "reference-1" },
          },
        })),
      );
      await authenticatedPage.goto("/en/game/game-1");
      await openGameMenu(authenticatedPage);
      await authenticatedPage.getByRole("menuitem", { name: /edit game/i }).click();
      const dialog = authenticatedPage.getByRole("dialog");
      await dialog.getByRole("radio", { name: "Only the people in this game" }).click();
      next.onFetch(async () => {
        await release.promise;
        return undefined;
      });
      await dialog.getByRole("button", { name: "Save" }).click();

      const radio = authenticatedPage.getByRole("radio", { name: "Self-report" });
      await expect(radio).toHaveAttribute("aria-disabled", "true");
      const card = dialog.locator("label").filter({ has: radio });
      await expect.soft(radio).toHaveCSS("opacity", "0.5");
      await expect.soft(card.getByText("Self-report", { exact: true })).toHaveCSS("opacity", "0.5");
      await expect
        .soft(card.getByText("Users can only enter their own stats"))
        .toHaveCSS("opacity", "0.5");
      await expect.soft(card).toHaveCSS("cursor", "not-allowed");
      release.resolve();
      await expect(dialog.getByRole("alert")).toHaveText("Check the date and time.");
      await expect(dialog.getByRole("alert")).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
    });

    test("authenticated: an edit form keeps what was typed after someone else changed the game", async ({
      authenticatedPage,
      next,
    }) => {
      const sent: UpdateGameInput[] = [];
      answerGamePage(next, { revision: 1, startDate: "2027-03-04T18:00:00Z" });
      await authenticatedPage.goto("/en/game/game-1");
      await openGameMenu(authenticatedPage);
      await authenticatedPage.getByRole("menuitem", { name: /edit game/i }).click();
      const dialog = authenticatedPage.getByRole("dialog", { name: "Edit Game" });
      const chosen = dialog.getByRole("radio", { name: "Only the people in this game" });
      const saveButton = dialog.getByRole("button", { name: "Save" });
      await chosen.click();

      answerGamePage(next, { revision: 2, startDate: "2027-03-11T18:00:00Z" });
      next.onFetch(
        answer(UpdateGameDocument, ({ input }) => {
          sent.push(input);
          return {
            data: { updateGame: { __typename: "RefusedError" as const, reference: "reference-1" } },
          };
        }),
      );
      await saveButton.click();

      await expect(
        authenticatedPage.getByText("That's no longer possible. This page now shows the latest."),
      ).toBeVisible();
      await expect(authenticatedPage.getByText(/Mar(ch)? 11/).first()).toBeVisible();
      await expect(chosen).toBeChecked();

      next.onFetch(
        answer(UpdateGameDocument, ({ input }) => {
          sent.push(input);
          return { data: { updateGame: { __typename: "UpdateGameResponse" as const } } };
        }),
      );
      await saveButton.click();

      await expect(dialog).toHaveCount(0);
      const onlyTheVisibility = { id: "game-1", visibility: "PRIVATE" };
      expect(sent).toEqual([onlyTheVisibility, onlyTheVisibility]);
    });
  });

  test("authenticated: only the allowed action shows", async ({ authenticatedPage, next }) => {
    answerGamePage(next, { ...nothingAllowed, canStart: true });
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByRole("button", { name: "Start Game" }),
    ).toBeVisible();
    await openGameMenu(authenticatedPage);
    await expect(authenticatedPage.getByRole("menuitem")).toHaveText(["Report"]);
  });

  test("authenticated: a cancelled game can be deleted", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, { gameStatus: "CANCELLED" });
    await page.goto("/en/game/game-1");
    await openGameMenu(page);

    await expect(page.getByRole("menuitem", { name: "Delete Game" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Edit Game" })).toHaveCount(0);
  });

  test("unauthenticated: public game shows no management controls", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerVisitedGamePage(next, nothingAllowed);
    await unauthenticatedPage.goto("/en/game/game-1");
    await expect(
      unauthenticatedPage.getByLabel(/basketball/i).first(),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: /more options/i }),
    ).toHaveCount(0);
    await expect(
      unauthenticatedPage.getByRole("button", { name: "Start Game" }),
    ).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test("unauthenticated: a public game says the rules it is played by", async ({ page, next }) => {
      answerVisitedGamePage(next, {
        sportType: "VOLLEYBALL",
        gameStatus: "IN_PROGRESS",
        metadata: {
          __typename: "VolleyballGameMetadata",
          volleyballFormat: "INDOOR",
          volleyballBestOf: 5,
          pointsPerSet: 25,
          pointsPerFinalSet: 15,
          winByTwo: true,
        },
        ...nothingAllowed,
      });
      await page.goto("/en/game/game-1");

      const rules = page.getByRole("list", { name: "Game Rules" });
      await expect(rules).toMatchAriaSnapshot(`
        - list "Game Rules":
          - /children: deep-equal
          - listitem: Best of 5 sets
          - listitem: Sets to 25
          - listitem: Final set to 15
          - listitem: Win by 2
      `);
      await expect(rules).toBeInViewport({ ratio: 1 });
      await expectNoSidewaysScroll(page.locator("html"));
    });
  });

  test.describe("editing the rules on a phone", () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test("authenticated: a rule changed to Not set is no longer said on the page", async ({
      authenticatedPage: page,
      next,
    }) => {
      const pickleball = {
        __typename: "PickleballGameMetadata" as const,
        pickleballFormat: "DOUBLES" as const,
        pickleballBestOf: 3,
        pointsPerGame: 11,
        scoringType: null,
        winByTwo: null,
      };
      const sent: UpdateGameInput[] = [];
      answerGamePage(next, { sportType: "PICKLEBALL", metadata: pickleball, revision: 1 });
      await page.goto("/en/game/game-1");
      const said = page.getByRole("list", { name: "Game Rules" }).getByRole("listitem");
      await expect(said).toHaveText([/^Best of 3 games/, "Games to 11"]);
      await openGameMenu(page);
      await page.getByRole("menuitem", { name: "Edit Game" }).click();
      const dialog = page.getByRole("dialog", { name: "Edit Game" });
      await dialog.getByRole("button", { name: "Game Rules" }).click();
      const bestOf = dialog.getByRole("combobox", { name: "Best Of" });
      await expect(bestOf).toContainText("3");
      await bestOf.click();
      await page.getByRole("option", { name: "Not set" }).click();
      await expect(bestOf).toContainText("Not set");
      await expectNoSidewaysScroll(dialog);

      answerGamePage(next, {
        sportType: "PICKLEBALL",
        metadata: { ...pickleball, pickleballBestOf: null },
        revision: 2,
      });
      next.onFetch(
        answer(UpdateGameDocument, ({ input }) => {
          sent.push(input);
          return { data: { updateGame: { __typename: "UpdateGameResponse" as const } } };
        }),
      );
      await dialog.getByRole("button", { name: "Save" }).click();

      await expect(dialog).toHaveCount(0);
      await expect(said).toHaveText(["Games to 11"]);
      expect(sent).toEqual([{ id: "game-1", metadata: { pickleball: { bestOf: null } } }]);
    });
  });

  test("unauthenticated: a public game shows the stats of its players", async ({
    unauthenticatedPage,
    next,
  }) => {
    const alice = mockUserRef("user-alice", "Alice Example");
    answerVisitedGamePage(
      next,
      {
        gameStatus: "COMPLETE",
        ...nothingAllowed,
        sides: [mockTeam({ athletes: mockAthletes(alice) })],
      },
      { BASKETBALL: [mockBasketballStatsRow({ athlete: { id: athleteIdOf(alice) }, points: 23 })] },
    );
    await unauthenticatedPage.goto("/en/game/game-1");

    const main = unauthenticatedPage.getByRole("main");
    const team = main.getByRole("button", { name: /Team A/ });
    await waitUntilLive(team);
    await team.click();
    await expect(
      main.getByRole("gridcell", { name: "Alice Example, Points, 23" }),
    ).toHaveText("23");
  });

  test("authenticated: a non-manager can join a team of a PUBLIC game but sees no Add Team", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      visibility: "PUBLIC",
      ...nothingAllowed,
      sides: [mockTeam({ id: "team-a", canJoin: true })],
    });
    next.onFetch(
      answer(AddAthleteDocument, ({ input }) => {
        expect(input).toEqual({
          requestId: expect.any(String),
          gameId: "game-1",
          sideId: "team-a",
          athlete: { userId: TEST_BACKEND_USER_ID },
          token: null,
        });
        answerGamePage(next, {
          visibility: "PUBLIC",
          ...nothingAllowed,
          canLeave: true,
          sides: [
            mockTeam({
              id: "team-a",
              athletes: mockAthletes(mockUserRef(TEST_BACKEND_USER_ID, "Test Player")),
            }),
          ],
        });
        return {
          data: {
            addAthlete: { __typename: "AddAthleteResponse" as const },
          },
        };
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    const joinButton = authenticatedPage.getByRole("button", { name: "Join Team" }).first();
    await expect(joinButton).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: /add team/i }),
    ).toHaveCount(0);

    await waitUntilLive(joinButton);
    await joinButton.click();
    await expect(authenticatedPage.getByRole("button", { name: "Leave Team" })).toBeVisible();
    await expect(joinButton).toHaveCount(0);
  });

  test("authenticated: joining a doubles team that filled up meanwhile brings the page up to date", async ({
    authenticatedPage: page,
    next,
  }) => {
    const alice = mockUserRef("user-alice", "Alice Example");
    const bob = mockUserRef("user-bob", "Bob Example");
    const doubles = (revision: number, team: MockSide): Partial<MockGame> => ({
      ...tennisDoubles,
      ...nothingAllowed,
      revision,
      sides: [team],
    });
    answerGamePage(next, doubles(1, mockTeam({ athletes: mockAthletes(alice), canJoin: true })));
    await page.goto("/en/game/game-1");
    const joinButton = page.getByRole("button", { name: "Join Team" });
    await waitUntilLive(joinButton);

    answerGamePage(next, doubles(2, mockTeam({ athletes: mockAthletes(alice, bob) })));
    next.onFetch(
      answer(AddAthleteDocument, () => ({
        data: {
          addAthlete: {
            __typename: "RefusedError" as const,
            reference: "reference-1",
          },
        },
      })),
    );
    await joinButton.click();

    await expect(
      page.getByText("That's no longer possible. This page now shows the latest."),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Bob Example" }),
    ).toBeVisible();
    await expect(joinButton).toHaveCount(0);
  });

  test("authenticated: somebody with stats is asked before leaving, and a refusal says so", async ({
    authenticatedPage: page,
    next,
  }) => {
    const [me] = mockAthletes(mockUserRef(TEST_BACKEND_USER_ID, "Test Player"));
    const game: Partial<MockGame> = {
      gameStatus: "COMPLETE",
      ...nothingAllowed,
      canLeave: true,
      sides: [mockTeam({ athletes: [me] })],
    };
    const stats = {
      BASKETBALL: [mockBasketballStatsRow({ athlete: { id: me.id }, points: 4 })],
    };
    answerGamePage(next, { ...game, revision: 1 }, stats);
    next.onFetch(
      answer(RemoveAthletesDocument, () => {
        answerGamePage(next, { ...game, revision: 2, canLeave: false }, stats);
        return {
          data: {
            removeAthletes: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    await page.goto("/en/game/game-1");
    const leave = page.getByRole("button", { name: "Leave Team" });
    await waitUntilLive(leave);

    await leave.click();
    const question = page.getByRole("alertdialog", { name: "Leave Team" });
    await expect(question).toHaveAccessibleDescription(
      "The stats recorded for you in this game will be deleted.",
    );
    await question.getByRole("button", { name: "Leave Team" }).click();

    await expect(
      page.getByText("That's no longer possible. This page now shows the latest."),
    ).toBeVisible();
    await expect(question).toHaveCount(0);
    await expect(leave).toHaveCount(0);
    await page.getByRole("button", { name: "Team A 1 member" }).click();
    await expect(page.getByRole("gridcell", { name: "Test Player, Points, 4" })).toBeVisible();
  });

  test("authenticated: an organizer is asked before a singles side with stats and a score goes", async ({
    authenticatedPage: page,
    next,
  }) => {
    const alice = mockSingles(mockUserRef("user-alice", "Alice Example"), {
      id: "p1",
      score: tennisScore(1, [6]),
    });
    const bob = mockSingles(mockUserRef("user-bob", "Bob Example"), { id: "p2" });
    const game: Partial<MockGame> = {
      ...tennisDoubles,
      metadata: { ...tennisDoubles.metadata, tennisFormat: "SINGLES" },
      participationType: "INDIVIDUAL",
      gameStatus: "IN_PROGRESS",
    };
    answerGamePage(next, { ...game, revision: 1, sides: [alice, bob] }, {
      TENNIS: [mockTennisStatsRow({ athlete: { id: alice.athletes[0].id }, aces: 4 })],
    });
    next.onFetch(
      answer(RemoveSideDocument, ({ input }) => {
        expect(input).toEqual({ id: "p1" });
        answerGamePage(next, { ...game, revision: 2, sides: [bob] }, { TENNIS: [] });
        return { data: { removeSide: { __typename: "RemoveSideResponse" as const } } };
      }),
    );
    await page.goto("/en/game/game-1");
    const remove = page.getByRole("button", { name: "Remove member Alice Example" });
    await waitUntilLive(remove);

    await remove.click();
    const question = page.getByRole("alertdialog", { name: "Remove member" });
    await expect(question).toHaveAccessibleDescription(
      "The stats and the score of Alice Example in this game will be deleted.",
    );
    await question.getByRole("button", { name: "Remove", exact: true }).click();

    await expect(question).toHaveCount(0);
    await expect(remove).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Remove member Bob Example" })).toBeVisible();
  });

  test("authenticated: an organizer takes a guest off a team with the keyboard alone", async ({
    authenticatedPage: page,
    next,
  }) => {
    const alice = mockUserRef("user-alice", "Alice Example");
    const team = mockTeam({ athletes: mockAthletes(alice, mockGuest("Gus")) });
    answerGamePage(next, { revision: 1, sides: [team] });
    await page.goto("/en/game/game-1");
    const removeAlice = page.getByRole("button", { name: "Remove member Alice Example" });
    const removeGus = page.getByRole("button", { name: "Remove member Gus" });
    await waitUntilLive(removeAlice);

    await removeAlice.focus();
    await page.keyboard.press("Tab");
    await expect(removeGus).toBeFocused();
    await expect(removeGus.locator("..")).toHaveCSS("opacity", "1");
    await expect(removeAlice.locator("..")).toHaveCSS("opacity", "0");

    next.onFetch(
      answer(RemoveAthletesDocument, ({ input }) => {
        expect(input).toEqual({ gameId: "game-1", athleteIds: [team.athletes[1].id] });
        answerGamePage(next, {
          revision: 2,
          sides: [{ ...team, athletes: team.athletes.slice(0, 1) }],
        });
        return { data: { removeAthletes: { __typename: "RemoveAthletesResponse" as const } } };
      }),
    );
    await page.keyboard.press("Enter");
    await page
      .getByRole("alertdialog", { name: "Remove member" })
      .getByRole("button", { name: "Remove" })
      .press("Enter");

    await expect(page.getByText("1 member", { exact: true })).toBeVisible();
    await expect(page.getByText("Gus", { exact: true })).toHaveCount(0);
  });

  test("authenticated: an organizer moves an athlete to the other team with the keyboard alone", async ({
    authenticatedPage: page,
    next,
  }) => {
    const [alice, gus] = mockAthletes(
      mockUserRef("user-alice", "Alice Example"),
      mockGuest("Gus"),
    );
    const teams = (hawks: MockSide["athletes"], owls: MockSide["athletes"]) => [
      mockTeam({ id: "team-hawks", name: "Hawks", athletes: hawks }),
      mockTeam({ id: "team-owls", name: "Owls", athletes: owls }),
    ];
    answerGamePage(next, { revision: 1, sides: teams([alice, gus], []) });
    await page.goto("/en/game/game-1");
    const cardOf = (team: string) =>
      page.locator(".shadow-card").filter({ has: page.getByText(team, { exact: true }) });
    const options = page.getByRole("button", { name: "Options for Gus" });
    const menu = page.getByRole("menu", { name: "Options for Gus" });
    await expect(cardOf("Hawks").getByText("Gus", { exact: true })).toBeVisible();
    await waitUntilLive(options);

    await options.focus();
    await page.keyboard.press("Enter");
    await expect(menu.getByRole("menuitem")).toHaveText(["Move to the other team", "Remove"]);
    await expect(menu.getByRole("menuitem", { name: "Move to the other team" })).toBeFocused();
    await expect(options.locator("..")).toHaveCSS("opacity", "1");
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "Remove" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(options).toBeFocused();

    next.onFetch(
      answer(MoveAthleteDocument, ({ input }) => {
        expect(input).toEqual({ athleteId: gus.id, sideId: "team-owls" });
        answerGamePage(next, { revision: 2, sides: teams([alice], [gus]) });
        return { data: { moveAthlete: { __typename: "MoveAthleteResponse" as const } } };
      }),
    );
    await page.keyboard.press("Enter");
    await expect(menu.getByRole("menuitem", { name: "Move to the other team" })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(cardOf("Owls").getByText("Gus", { exact: true })).toBeVisible();
    await expect(cardOf("Hawks").getByText("Gus", { exact: true })).toHaveCount(0);
    await expect(menu).toHaveCount(0);
    await expectToKeepFocus(page.locator("#participants-title"));
  });

  test("authenticated: a member who plays moves somebody to the other team, and cannot take anybody off", async ({
    authenticatedPage: page,
    next,
  }) => {
    const [me, bob] = mockAthletes(
      mockUserRef(TEST_BACKEND_USER_ID, "Test Player"),
      mockUserRef("user-bob", "Bob Example"),
    );
    const gameWith = (
      revision: number,
      hawks: MockSide["athletes"],
      owls: MockSide["athletes"],
    ): Partial<MockGame> => ({
      ...belongsToGroup,
      ...nothingAllowed,
      canManageSides: true,
      revision,
      sides: [
        mockTeam({ id: "team-hawks", name: "Hawks", athletes: hawks }),
        mockTeam({ id: "team-owls", name: "Owls", athletes: owls }),
      ],
    });
    answerGamePage(next, gameWith(1, [me, bob], []));
    next.onFetch(
      answer(MoveAthleteDocument, ({ input }) => {
        expect(input).toEqual({ athleteId: bob.id, sideId: "team-owls" });
        answerGamePage(next, gameWith(2, [me], [bob]));
        return { data: { moveAthlete: { __typename: "MoveAthleteResponse" as const } } };
      }),
    );
    await page.goto("/en/game/game-1");
    const options = page.getByRole("button", { name: "Options for Bob Example" });
    await waitUntilLive(options);
    await expect(page.getByRole("button", { name: "Team options" })).toHaveCount(0);

    await options.click();
    await expect(page.getByRole("menuitem")).toHaveText(["Move to the other team"]);
    await page.getByRole("menuitem", { name: "Move to the other team" }).click();

    const owls = page
      .locator(".shadow-card")
      .filter({ has: page.getByText("Owls", { exact: true }) });
    await expect(owls.getByRole("link", { name: "Bob Example" })).toBeVisible();
  });

  test("authenticated: somebody on one team joins the other in one step", async ({
    authenticatedPage: page,
    next,
  }) => {
    const [me] = mockAthletes(mockUserRef(TEST_BACKEND_USER_ID, "Test Player"));
    const gameWithMeOn = (mine: string, revision: number): Partial<MockGame> => ({
      ...nothingAllowed,
      canLeave: true,
      revision,
      sides: ["Hawks", "Owls"].map((name) =>
        mockTeam({
          id: `team-${name}`,
          name,
          athletes: name === mine ? [me] : [],
          canJoin: name !== mine,
        }),
      ),
    });
    answerGamePage(next, gameWithMeOn("Hawks", 1));
    next.onFetch(
      answer(MoveAthleteDocument, ({ input }) => {
        expect(input).toEqual({ athleteId: me.id, sideId: "team-Owls", token: null });
        answerGamePage(next, gameWithMeOn("Owls", 2));
        return { data: { moveAthlete: { __typename: "MoveAthleteResponse" as const } } };
      }),
    );
    await page.goto("/en/game/game-1");
    const cardOf = (team: string) =>
      page.locator(".shadow-card").filter({ has: page.getByText(team, { exact: true }) });
    const join = cardOf("Owls").getByRole("button", { name: "Join Team" }).first();
    await waitUntilLive(join);

    await join.click();

    await expect(cardOf("Owls").getByRole("link", { name: "Test Player" })).toBeVisible();
    await expect(cardOf("Owls").getByRole("button", { name: "Leave Team" })).toBeVisible();
    await expect(cardOf("Hawks").getByRole("link", { name: "Test Player" })).toHaveCount(0);
    await expectToKeepFocus(page.locator("#participants-title"));
  });

  for (const width of [375, 1280]) {
    test(`authenticated: at ${width} px the message about a failed Add Team lies over the dialog, which stays in use`, async ({
      authenticatedPage: page,
      next,
    }) => {
      answerGamePage(next, { sides: [mockTeam()] });
      next.onFetch(answer(AddSideDocument, () => new Response(null, { status: 500 })));
      await page.setViewportSize({ width, height: 667 });
      await page.goto("/en/game/game-1");
      const addTeam = page.getByRole("button", { name: "Add Team" });
      await waitUntilLive(addTeam);
      await addTeam.click();
      const dialog = page.getByRole("dialog", { name: "Add Team" });
      const name = dialog.getByLabel("Team Name");
      const submit = dialog.getByRole("button", { name: "Add Team" });
      await name.fill("Reds");
      await submit.click();

      const message = page
        .getByRole("region", { name: "Notifications" })
        .getByRole("dialog", { name: "Something went wrong. Try again." });
      await message.click();
      await expect(message).toBeInViewport({ ratio: 1 });
      await message.getByRole("button", { name: "Close" }).click();

      await expect(message).toHaveCount(0);
      await expect(name).toHaveValue("Reds");
      await name.fill("Blues");
      await expect(name).toHaveValue("Blues");
    });
  }

  test("authenticated: Add Team leaves the keyboard where it is while it sends and when it fails, and a good one takes it back to the opener", async ({
    authenticatedPage: page,
    next,
  }) => {
    const { promise: failure, resolve: fail } = Promise.withResolvers<Response>();
    let failed = 0;
    answerGamePage(next, { sides: [mockTeam()] });
    next.onFetch(
      answer(AddSideDocument, () => {
        failed += 1;
        return failure;
      }),
    );
    await page.goto("/en/game/game-1");
    const addTeam = page.getByRole("button", { name: "Add Team" });
    await waitUntilLive(addTeam);
    await addTeam.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Add Team" });
    const name = dialog.getByLabel("Team Name");
    await name.fill("Reds");
    await name.press("Enter");
    await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await expect(page.getByText("Sending…")).toBeAttached();
    await expectToKeepFocus(name);
    await page.keyboard.type("x");
    await page.keyboard.press("Enter");
    fail(new Response(null, { status: 500 }));
    await expect(dialog.getByRole("button", { name: "Add Team" })).toBeEnabled();
    await expect(page.getByText("Sending…")).not.toBeAttached();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("Reds");
    expect(failed).toBe(1);

    next.onFetch(
      answer(AddSideDocument, () => ({
        data: {
          addSide: { __typename: "AddSideResponse" as const },
        },
      })),
    );
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(addTeam).toBeFocused();
  });

  test("authenticated: a second press on Add Team while it sends leaves the keyboard on the button and sends nothing", async ({
    authenticatedPage: page,
    next,
  }) => {
    const { promise: failure, resolve: fail } = Promise.withResolvers<Response>();
    let requests = 0;
    answerGamePage(next, { sides: [mockTeam()] });
    next.onFetch(
      answer(AddSideDocument, () => {
        requests += 1;
        return failure;
      }),
    );
    await page.goto("/en/game/game-1");
    const addTeam = page.getByRole("button", { name: "Add Team" });
    await waitUntilLive(addTeam);
    await addTeam.click();
    const dialog = page.getByRole("dialog", { name: "Add Team" });
    await dialog.getByLabel("Team Name").fill("Reds");
    const submit = dialog.locator("button[type=submit]");
    await submit.press("Enter");
    await expect(submit).toHaveText("Saving…");
    await expectToKeepFocus(submit);

    await submit.click({ force: true });
    await expectToKeepFocus(submit);

    fail(new Response(null, { status: 500 }));
    await expect(submit).toBeEnabled();
    await expect(submit).toBeFocused();
    expect(requests).toBe(1);
  });

  test("authenticated: a failed Close for Players leaves the keyboard on the button of its menu", async ({
    authenticatedPage: page,
    next,
  }) => {
    const { promise: failure, resolve: fail } = Promise.withResolvers<Response>();
    answerGamePage(next, { gameStatus: "COMPLETE" });
    next.onFetch(answer(FinalizeGameResultsDocument, () => failure));
    await page.goto("/en/game/game-1");
    await openGameMenu(page);
    await page.getByRole("menuitem", { name: "Close for Players" }).press("Enter");
    await expect(page.getByRole("menu")).toHaveCount(0);
    const menuButton = page.getByRole("button", { name: "More options" });
    await expect(menuButton).toBeDisabled();
    fail(new Response(null, { status: 500 }));

    await expect(menuButton).toBeEnabled();
    await expect(menuButton).toBeFocused();
  });

  test("authenticated: Close for Players says that it is done, and the keyboard keeps a place", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, { gameStatus: "COMPLETE", sides: scoredTeams });
    next.onFetch(
      answer(FinalizeGameResultsDocument, () => {
        answerGamePage(next, {
          gameStatus: "COMPLETE",
          revision: 2,
          sides: scoredTeams,
          canFinalizeResults: false,
          canUnfinalizeResults: true,
        });
        return {
          data: { finalizeGameResults: { __typename: "FinalizeGameResultsResponse" as const } },
        };
      }),
    );
    await page.goto("/en/game/game-1");
    await openGameMenu(page);
    await page.getByRole("menuitem", { name: "Close for Players" }).press("Enter");

    await expect(page.getByText("The game is closed for players").first()).toBeVisible();
    await expectToKeepFocus(page.locator("#game-status"));
    await openGameMenu(page);
    await expect(page.getByRole("menuitem", { name: "Open for Players" })).toBeVisible();
  });

  test("authenticated: a person who may join no team sees no Join and no reason", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, {
      ...nothingAllowed,
      sides: [
        mockTeam({
          id: "team-a",
          name: "Team A",
          athletes: mockAthletes(mockUserRef("user-alice", "Alice Example")),
        }),
        mockTeam({ id: "team-b", name: "Team B" }),
      ],
    });
    await page.goto("/en/game/game-1");

    const participants = page.locator("section").filter({
      has: page.getByRole("heading", { name: "Participants" }),
    });
    await expect(participants).toMatchAriaSnapshot(`
      - /children: deep-equal
      - heading "Participants" [level=2]
      - text: Team A 1 member
      - list:
        - listitem:
          - text: AE
          - link "Alice Example":
            - /url: /en/user/alice
      - text: Team B 0 members
      - paragraph: This team is waiting for members
    `);
    await expect(participants.locator("[title]")).toHaveCount(0);
    await expect(page.getByRole("main").getByText(/join/i)).toHaveCount(0);
  });

  test("authenticated: singles side with nobody in it shows as Athlete", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      sportType: "TENNIS",
      gameStatus: "COMPLETE",
      metadata: {
        __typename: "TennisGameMetadata",
        tennisFormat: "SINGLES",
        tennisBestOf: 3,
        tiebreakFinalSet: true,
      },
      sides: [
        mockSingles(mockUserRef("user-99", "Alice Example"), {
          id: "p1",
          score: tennisScore(2, [6, 3, 6]),
        }),
        mockSingles(null, { id: "p2", score: tennisScore(1, [4, 6, 2]) }),
      ],
    });
    await authenticatedPage.goto("/en/game/game-1");

    const hero = authenticatedPage
      .locator("section")
      .filter({ has: authenticatedPage.getByRole("img", { name: "Tennis" }) });
    await expect(hero.getByText("Alice Example")).toBeVisible();
    await expect(
      hero.getByText("Athlete", { exact: true }),
    ).toBeVisible();

    const participantsSection = authenticatedPage.locator("section").filter({
      has: authenticatedPage.getByRole("heading", { name: "Participants" }),
    });
    await expect(
      participantsSection.getByRole("link", { name: "Alice Example" }),
    ).toBeVisible();
    await expect(
      participantsSection.getByText("Athlete", { exact: true }),
    ).toBeVisible();
    await expect(
      participantsSection.getByRole("link", { name: "Athlete" }),
    ).toHaveCount(0);
  });

  test("authenticated: planned tennis game stored without best-of saves an edited score", async ({
    authenticatedPage,
    next,
  }) => {
    let sent: SaveGameScoreInput | undefined;
    answerGamePage(next, {
      sportType: "TENNIS",
      gameStatus: "COMPLETE",
      metadata: {
        __typename: "TennisGameMetadata",
        tennisFormat: "SINGLES",
        tennisBestOf: null,
        tiebreakFinalSet: true,
      },
      sides: [
        mockSingles(mockUserRef("user-1", "Alice Example"), {
          id: "p1",
          score: tennisScore(2, [6, 6]),
        }),
        mockSingles(mockUserRef("user-2", "Bob Example"), {
          id: "p2",
          score: tennisScore(0, [3, 4]),
        }),
      ],
    });
    next.onFetch(
      answer(SaveGameScoreDocument, ({ input }) => {
        sent = input;
        return { data: { saveGameScore: { __typename: "SaveGameScoreResponse" as const } } };
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");

    const editButton = authenticatedPage.getByRole("button", { name: "Change Result" });
    await waitUntilLive(editButton);
    await editButton.click();
    await authenticatedPage.getByRole("button", { name: "Save Score" }).click();

    await expect(editButton).toBeFocused();
    expect(sent).toEqual({
      gameId: "game-1",
      sides: [
        {
          sideId: "p1",
          score: {
            tennisSets: [
              { games: 6, tiebreakPoints: null },
              { games: 6, tiebreakPoints: null },
            ],
          },
        },
        {
          sideId: "p2",
          score: {
            tennisSets: [
              { games: 3, tiebreakPoints: null },
              { games: 4, tiebreakPoints: null },
            ],
          },
        },
      ],
    });
  });
});

test("authenticated: adding the score of a complete game shows it, with the focus on its button", async ({
  authenticatedPage,
  next,
}) => {
  answerGamePage(next, {
    gameStatus: "COMPLETE",
    revision: 1,
    sides: [mockTeam({ id: "p1", name: "Team A" }), mockTeam({ id: "p2", name: "Team B" })],
  });
  await authenticatedPage.goto("/en/game/game-1");
  await expect(authenticatedPage.getByText("Team A vs Team B")).toBeVisible();

  answerGamePage(next, { gameStatus: "COMPLETE", revision: 2, sides: scoredTeams });
  next.onFetch(
    answer(SaveGameScoreDocument, () => ({
      data: { saveGameScore: { __typename: "SaveGameScoreResponse" as const } },
    })),
  );
  const addButton = authenticatedPage.getByRole("button", { name: "Enter Result" });
  await waitUntilLive(addButton);
  await addButton.click();
  await authenticatedPage.getByRole("spinbutton", { name: "Team A" }).fill("45");
  await authenticatedPage.getByRole("spinbutton", { name: "Team B" }).fill("38");
  await authenticatedPage.getByRole("button", { name: "Save Score" }).click();

  const main = authenticatedPage.getByRole("main");
  await expect(main.getByText("45", { exact: true })).toBeVisible();
  await expect(main.getByText("38", { exact: true })).toBeVisible();
  await expect(authenticatedPage.getByRole("button", { name: "Change Result" })).toBeFocused();
});

test("authenticated: a click at the edge of a score does not change it", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, { gameStatus: "COMPLETE", sides: scoredTeams });
  await page.goto("/en/game/game-1");
  await openScoreForm(page);

  const teamB = page.getByRole("spinbutton", { name: "Team B" });
  await teamB.click({ position: { x: 62, y: 14 } });

  await expect(teamB).toBeFocused();
  await expect(teamB).toHaveValue("38");
});

test.describe("a long tennis score on a 320px-wide phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  function singlesSides(longNamedScore: SideScoreFragment, bobScore: SideScoreFragment) {
    return [
      mockSingles(longNamed, { id: "p1", score: longNamedScore }),
      mockSingles(mockUserRef("user-bob", "Bob Example"), { id: "p2", score: bobScore }),
    ];
  }

  const longTennisGame = {
    sportType: "TENNIS",
    metadata: {
      __typename: "TennisGameMetadata",
      tennisFormat: "SINGLES",
      tennisBestOf: 5,
      tiebreakFinalSet: true,
    },
    sides: singlesSides(
      tennisScore(2, [7, [6, 4], 7, [6, 10]]),
      tennisScore(2, [[6, 5], 7, [6, 3], 7]),
    ),
  } satisfies Partial<MockGame>;

  test("authenticated: every part of its form is in reach", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, { ...longTennisGame, gameStatus: "IN_PROGRESS" });
    await page.goto("/en/game/game-1");
    await openScoreForm(page);

    const form = page.locator("form", { has: page.getByRole("button", { name: "Save Score" }) });
    await expect(form.getByRole("spinbutton")).toHaveCount(12);
    await expect(form.getByRole("button")).toHaveCount(7);
    const outOfReach = await form.locator("input, button").evaluateAll((controls) =>
      controls
        .map((control) => control.getBoundingClientRect())
        .filter(
          ({ left, right, width, height }) =>
            left < 0 || right > window.innerWidth || width < 44 || height < 44,
        ),
    );
    expect(outOfReach).toEqual([]);
    await expectNoSidewaysScroll(form);
    for (const card of await form.getByRole("group", { name: /^Set \d$/ }).all()) {
      await expectNoSidewaysScroll(card);
    }
    await expectNoSidewaysScroll(page.locator("html"));
  });

  async function focusAtLowerEdge(control: Locator, atEdge = control) {
    await control.evaluate((element) => element.focus({ preventScroll: true }));
    await atEdge.evaluate((element) =>
      window.scrollBy({
        top: element.getBoundingClientRect().bottom - window.innerHeight + 10,
        behavior: "instant",
      }),
    );
  }

  const waysToANumber = [
    {
      way: "Tab",
      leadsTo: "Bob Example, Set 2",
      go: async (page: Page, number: Locator) => {
        const before = page.getByRole("spinbutton", { name: `${longNamed.displayName}, Set 2` });
        await focusAtLowerEdge(before, number);
        await page.keyboard.press("Tab");
      },
    },
    {
      way: "a refused Save",
      leadsTo: "Bob Example, Set 2",
      go: async (page: Page, number: Locator) => {
        await number.fill("1000");
        await focusAtLowerEdge(page.getByRole("spinbutton", { name: "Bob Example, Set 1" }), number);
        await page.keyboard.press("Enter");
      },
    },
    {
      way: "Add Set",
      leadsTo: `${longNamed.displayName}, Set 5`,
      go: async (page: Page) => {
        await focusAtLowerEdge(page.getByRole("button", { name: "Add Set" }));
        await page.keyboard.press("Enter");
      },
    },
  ];

  for (const { way, leadsTo, go } of waysToANumber) {
    test(`authenticated: the bar and the New Game button never cover the number ${way} leads to`, async ({
      authenticatedPage: page,
      next,
    }) => {
      answerGamePage(next, { ...longTennisGame, gameStatus: "COMPLETE" });
      await page.goto("/en/game/game-1");
      const newGame = (await page.locator("[data-slot=new-game]").boundingBox())!;
      await openScoreForm(page);
      await expect(
        page.getByRole("spinbutton", { name: `${longNamed.displayName}, Set 4` }),
      ).toBeFocused();

      const number = page.getByRole("spinbutton", { name: leadsTo });
      await go(page, number);

      await expect(number).toBeFocused();
      const lowerEdge = () => number.evaluate((input) => input.getBoundingClientRect().bottom);
      await expect.poll(lowerEdge).toBeLessThanOrEqual(newGame.y + 1);
    });
  }

  test("authenticated: a number clicked low on the page is replaced by what is typed", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerGamePage(next, { ...longTennisGame, gameStatus: "COMPLETE" });
    await page.goto("/en/game/game-1");
    await openScoreForm(page);

    const number = page.getByRole("spinbutton", { name: "Bob Example, Set 2" });
    await number.fill("358");
    await focusAtLowerEdge(page.getByRole("button", { name: "Cancel" }), number);
    await number.click({ position: { x: 40, y: 4 } });
    await page.keyboard.type("7");

    await expect(number).toHaveValue("7");
  });

  test("authenticated: each set stays on one line", async ({ authenticatedPage: page, next }) => {
    answerGamePage(next, {
      ...longTennisGame,
      gameStatus: "IN_PROGRESS",
      sides: singlesSides(
        tennisScore(3, [7, [6, 4], 7, [6, 10], 7]),
        tennisScore(2, [[6, 5], 7, [6, 3], 7, [6, 8]]),
      ),
    });
    await page.goto("/en/game/game-1");

    const hero = page.locator("section", { has: page.getByText("7-6(5)", { exact: true }) }).first();
    for (const textSize of [1, 2]) {
      await page.addStyleTag({ content: `html { font-size: ${textSize * 100}% }` });
      const heroBox = (await hero.boundingBox())!;
      for (const set of ["7-6(5)", "6(4)-7", "7-6(3)", "6(10)-7", "7-6(8)"]) {
        const box = (await hero.getByText(set, { exact: true }).boundingBox())!;
        expect(box.height).toBeLessThan(40 * textSize);
        expect(box.x).toBeGreaterThanOrEqual(heroBox.x);
        expect(box.x + box.width).toBeLessThanOrEqual(heroBox.x + heroBox.width);
      }
    }
  });
});

test("authenticated: a typed number replaces the old one, and a failed save keeps it and the keyboard's place", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, { gameStatus: "COMPLETE", sides: scoredTeams });
  next.onFetch(answer(SaveGameScoreDocument, () => new Response(null, { status: 500 })));
  await page.goto("/en/game/game-1");
  await openScoreForm(page);
  const teamA = page.getByRole("spinbutton", { name: "Team A" });
  await expect(teamA).toBeFocused();

  await page.keyboard.type("51");
  await expect(teamA).toHaveValue("51");
  const saveButton = page.getByRole("button", { name: "Save Score" });
  await saveButton.press("Enter");

  await expect(page.getByText("Something went wrong. Try again.")).toBeVisible();
  await expect(saveButton).toBeFocused();
  await expect(teamA).toHaveValue("51");
});

test("authenticated: a clicked number is replaced by what is typed", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGamePage(next, { gameStatus: "COMPLETE", sides: scoredTeams });
  await page.goto("/en/game/game-1");
  await openScoreForm(page);

  const teamB = page.getByRole("spinbutton", { name: "Team B" });
  await teamB.click();
  await page.keyboard.type("51");

  await expect(teamB).toHaveValue("51");
});

test.describe("ending a game", () => {
  async function confirmEnd(page: Page) {
    const endButton = page.getByRole("button", { name: "End Game" });
    await waitUntilLive(endButton);
    await endButton.click();
    await page
      .getByRole("alertdialog", { name: "End this game?" })
      .getByRole("button", { name: "End Game" })
      .click();
  }

  test("authenticated: ending a game moves the focus to its status", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "IN_PROGRESS",
      revision: 1,
      sides: scoredTeams,
    });
    await authenticatedPage.goto("/en/game/game-1");
    await expect(authenticatedPage.getByRole("button", { name: "End Game" })).toBeVisible();

    answerGamePage(next, { gameStatus: "COMPLETE", revision: 2, sides: scoredTeams });
    next.onFetch(
      answer(EndGameDocument, () => ({
        data: { endGame: { __typename: "EndGameResponse" as const } },
      })),
    );
    await confirmEnd(authenticatedPage);

    await expect(
      authenticatedPage.getByRole("main").getByText("Final", { exact: true }),
    ).toBeFocused();
    await expect(authenticatedPage.getByRole("button", { name: "End Game" })).toHaveCount(0);
  });

  test("authenticated: ending a game that was just cancelled brings the page up to date", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "IN_PROGRESS",
      revision: 1,
      sides: scoredTeams,
    });
    await authenticatedPage.goto("/en/game/game-1");
    const endButton = authenticatedPage.getByRole("button", { name: "End Game" });
    await expect(endButton).toBeVisible();

    answerGamePage(next, {
      gameStatus: "CANCELLED",
      revision: 2,
      sides: scoredTeams,
    });
    next.onFetch(
      answer(EndGameDocument, () => ({
        data: { endGame: { __typename: "RefusedError" as const, reference: "reference-1" } },
      })),
    );
    await confirmEnd(authenticatedPage);

    await expect(
      authenticatedPage.getByText("That's no longer possible. This page now shows the latest."),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("main").getByText("Cancelled", { exact: true }),
    ).toBeVisible();
    await expect(endButton).toHaveCount(0);
  });

  test("authenticated: a lost connection while ending a game keeps the page", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "IN_PROGRESS",
      revision: 1,
      sides: scoredTeams,
    });
    await authenticatedPage.goto("/en/game/game-1");
    const main = authenticatedPage.getByRole("main");
    const endButton = main.getByRole("button", { name: "End Game" });
    const status = main.getByText("Live", { exact: true });
    await expect(endButton).toBeVisible();
    await expect(status).toBeVisible();

    const pageRequests: string[] = [];
    await authenticatedPage.route("**/en/game/game-1*", (route) => {
      const request = route.request();
      const isEndGame = request.method() === "POST" && request.postData()?.includes('"game-1"');
      if (request.method() === "GET" || isEndGame) pageRequests.push(request.method());
      return isEndGame ? route.abort() : route.fallback();
    });
    await confirmEnd(authenticatedPage);

    await expect(
      authenticatedPage.getByText("Something went wrong. Try again."),
    ).toBeVisible();
    await expect(endButton).toBeEnabled();
    await expect(status).toBeVisible();
    expect(pageRequests).toEqual(["POST"]);
  });
});

test.describe("delete game confirmation", () => {
  async function openDeleteDialog(page: Page, next: NextFixture) {
    answerGamePage(next);
    await page.goto("/en/game/game-1");
    await openGameMenu(page);
    await page.getByRole("menuitem", { name: /delete/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    return dialog;
  }

  test("closes when a refusal shows that the person may no longer delete", async ({
    authenticatedPage,
    next,
  }) => {
    const dialog = await openDeleteDialog(authenticatedPage, next);

    answerGamePage(next, { revision: 2, ...nothingAllowed, canUpdate: true });
    next.onFetch(
      answer(DeleteGameDocument, () => ({
        data: { deleteGame: { __typename: "RefusedError" as const, reference: "reference-1" } },
      })),
    );
    await dialog.getByRole("button", { name: "Delete" }).click();

    await expect(
      authenticatedPage.getByText("That's no longer possible. This page now shows the latest."),
    ).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(authenticatedPage.getByRole("button", { name: /more options/i })).toBeFocused();
  });

  test.describe("on a 320px-wide phone", () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test("keeps a 16px margin on both sides", async ({ authenticatedPage, next }) => {
      const dialog = await openDeleteDialog(authenticatedPage, next);

      const rect = await dialog.boundingBox();
      expect(rect?.x).toBeGreaterThanOrEqual(16);
      expect((rect?.x ?? 0) + (rect?.width ?? 0)).toBeLessThanOrEqual(304);
    });
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("opens without animating", async ({ authenticatedPage, next }) => {
      const dialog = await openDeleteDialog(authenticatedPage, next);

      const duration = await dialog.evaluate(
        (el) => parseFloat(getComputedStyle(el).animationDuration),
      );
      expect(duration).toBeLessThan(0.001);
    });

    test("its buttons change colour without a transition", async ({ authenticatedPage, next }) => {
      const dialog = await openDeleteDialog(authenticatedPage, next);

      const duration = await dialog
        .getByRole("button", { name: /cancel/i })
        .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
      expect(duration).toBeLessThan(0.001);
    });
  });
});
