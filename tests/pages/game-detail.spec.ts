import type { Page } from "@playwright/test";
import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import { answerGraphQL } from "../fixtures/graphql-mock";
import {
  mockGame,
  mockGameDetailResponse,
  mockGameNotFoundResponse,
  mockGameViewerCan,
  mockParticipant,
} from "../fixtures/mock-data/games";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockMeResponse } from "../fixtures/mock-data/me";

const scoredTeams = buildConnection([
  mockParticipant({
    id: "p1",
    name: "Team A",
    metadata: { __typename: "BasketballParticipantMetadata", score: 45 },
  }),
  mockParticipant({
    id: "p2",
    name: "Team B",
    metadata: { __typename: "BasketballParticipantMetadata", score: 38 },
  }),
]);

test.describe("Game Detail Page", () => {
  test("[CRITICAL] unauthenticated: redirects to / for non-public game", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(
      answerGraphQL(() => mockGameDetailResponse({ visibility: "PRIVATE" })),
    );
    await unauthenticatedPage.goto("/en/game/game-1");
    await expect(unauthenticatedPage).toHaveURL(/\/en\/?$/);
  });

  test("[CRITICAL] authenticated: renders game hero", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByLabel(/basketball/i).first(),
    ).toBeVisible();
  });

  test("[CRITICAL] authenticated: game not found shows error", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(withMeGuard(mockGameNotFoundResponse));
    await authenticatedPage.goto("/en/game/nonexistent");
    await expect(
      authenticatedPage.getByText(/page not found/i),
    ).toBeVisible();
  });

  test("authenticated: game location is displayed", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("Test City, TS, US").first(),
    ).toBeVisible();
  });

  test("authenticated: participants section renders", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Participants" }),
    ).toBeVisible();
  });

  test("authenticated: completed basketball game renders with Final status", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "COMPLETE",
          participants: scoredTeams,
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("Final", { exact: true }),
    ).toBeVisible();
  });

  test("authenticated: a status and visibility the app does not know show no message key", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "POSTPONED",
          visibility: "SECRET",
          participants: scoredTeams,
        }),
      ),
    );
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
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          sportType: "CRICKET",
          metadata: { __typename: "CricketGameMetadata" },
          gameStatus: "COMPLETE",
          participants: scoredTeams,
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    const main = authenticatedPage.getByRole("main");
    await expect(main.getByText("Team A vs Team B")).toBeVisible();
    await expect(main).not.toContainText("CRICKET");
    await expect(authenticatedPage).toHaveTitle("Game Details");
  });

  test("authenticated: completed game with finalized results shows badge", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "FINALIZED",
          viewerGameRole: "OWNER",
          participants: buildConnection([
            mockParticipant({ id: "p1", name: "Team A" }),
            mockParticipant({ id: "p2", name: "Team B" }),
          ]),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText(/results finalized/i),
    ).toBeVisible();
  });

  test("authenticated: owner sees finalize option for completed game", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "COMPLETE",
          viewerGameRole: "OWNER",
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /more options/i }).click();
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /finalize results/i }),
    ).toBeVisible();
  });

  test("authenticated: owner sees unfinalize option for finalized game", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "FINALIZED",
          viewerGameRole: "OWNER",
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /more options/i }).click();
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /unfinalize results/i }),
    ).toBeVisible();
  });

  test("authenticated: finalize option hidden for scheduled game", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "SCHEDULED",
          viewerGameRole: "OWNER",
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /more options/i }).click();
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /finalize results/i }),
    ).not.toBeVisible();
  });

  test("authenticated: editor sees finalize option for completed game", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "COMPLETE",
          viewerGameRole: "EDITOR",
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /more options/i }).click();
    await expect(
      authenticatedPage.getByRole("menuitem", { name: /finalize results/i }),
    ).toBeVisible();
  });

  test("authenticated: edit dialog shows stat entry mode radio group", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          viewerGameRole: "OWNER",
          statEntryMode: "OPEN",
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /more options/i }).click();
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

  test.describe("edit dialog while saving", () => {
    test.use({ viewport: { width: 1280, height: 1400 } });

    test("authenticated: dims each stat entry card as a whole", async ({
      authenticatedPage,
      next,
    }) => {
      const release = Promise.withResolvers<void>();
      next.onFetch(
        answerGraphQL(async ({ field }) => {
          if (field === "me") return mockMeResponse();
          if (field === "updateGame") {
            await release.promise;
            return { data: null, errors: [{ message: "held" }] };
          }
          return mockGameDetailResponse({ viewerGameRole: "OWNER", statEntryMode: "OPEN" });
        }),
      );
      await authenticatedPage.goto("/en/game/game-1");
      await authenticatedPage.getByRole("button", { name: /more options/i }).click();
      await authenticatedPage.getByRole("menuitem", { name: /edit game/i }).click();
      const dialog = authenticatedPage.getByRole("dialog");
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
    });
  });

  test("authenticated: admin without a GameRole sees Start", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          viewerGameRole: null,
          viewerCan: mockGameViewerCan({
            update: true,
            start: true,
            cancel: true,
            addParticipants: true,
          }),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByRole("button", { name: "Start Game" }),
    ).toBeVisible();
  });

  test("authenticated: owner role without flags sees no actions", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          viewerGameRole: "OWNER",
          viewerCan: mockGameViewerCan(),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByLabel(/basketball/i).first(),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: /more options/i }),
    ).toHaveCount(0);
    await expect(
      authenticatedPage.getByRole("button", { name: "Start Game" }),
    ).toHaveCount(0);
  });

  test("unauthenticated: public game shows no management controls", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(
      answerGraphQL(() =>
        mockGameDetailResponse({
          viewerGameRole: null,
          viewerCan: mockGameViewerCan(),
        }),
      ),
    );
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

  test("authenticated: PUBLIC team game non-manager sees no Add Team", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          visibility: "PUBLIC",
          viewerGameRole: null,
          viewerCan: mockGameViewerCan({ join: true, addParticipants: false }),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByRole("heading", { name: "Participants" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: /add team/i }),
    ).toHaveCount(0);
  });

  test("authenticated: singles side with no participant shows as a former player", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      withMeGuard(() =>
        mockGameDetailResponse({
          sportType: "TENNIS",
          gameStatus: "COMPLETE",
          metadata: {
            __typename: "TennisGameMetadata",
            tennisFormat: "SINGLES",
            tennisBestOf: 3,
            tiebreakFinalSet: true,
          },
          participants: buildConnection([
            mockParticipant({
              __typename: "IndividualParticipant",
              id: "p1",
              participant: {
                __typename: "User",
                id: "user-99",
                displayName: "Alice Example",
                username: "alice",
                profilePicture: null,
              },
              metadata: {
                __typename: "TennisParticipantMetadata",
                setsWon: 2,
                sets: [
                  { gamesWon: 6, tiebreakPoints: null },
                  { gamesWon: 3, tiebreakPoints: null },
                  { gamesWon: 6, tiebreakPoints: null },
                ],
              },
            }),
            mockParticipant({
              __typename: "IndividualParticipant",
              id: "p2",
              participant: null,
              metadata: {
                __typename: "TennisParticipantMetadata",
                setsWon: 1,
                sets: [
                  { gamesWon: 4, tiebreakPoints: null },
                  { gamesWon: 6, tiebreakPoints: null },
                  { gamesWon: 2, tiebreakPoints: null },
                ],
              },
            }),
          ]),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");

    const hero = authenticatedPage
      .locator("section")
      .filter({ has: authenticatedPage.getByRole("img", { name: "Tennis" }) });
    await expect(hero.getByText("Alice Example")).toBeVisible();
    await expect(
      hero.getByText("Former player", { exact: true }),
    ).toBeVisible();

    const participantsSection = authenticatedPage.locator("section").filter({
      has: authenticatedPage.getByRole("heading", { name: "Participants" }),
    });
    await expect(
      participantsSection.getByRole("link", { name: "Alice Example" }),
    ).toBeVisible();
    await expect(
      participantsSection.getByText("Former player", { exact: true }),
    ).toBeVisible();
    await expect(
      participantsSection.getByRole("link", { name: "Former player" }),
    ).toHaveCount(0);
  });

  test("authenticated: planned tennis game stored without best-of saves an edited score", async ({
    authenticatedPage,
    next,
  }) => {
    let captured = "";
    const game = mockGame({
      sportType: "TENNIS",
      gameStatus: "COMPLETE",
      metadata: {
        __typename: "TennisGameMetadata",
        tennisFormat: "SINGLES",
        tennisBestOf: 0,
        tiebreakFinalSet: true,
      },
      participants: buildConnection([
        mockParticipant({
          __typename: "IndividualParticipant",
          id: "p1",
          participant: {
            __typename: "User",
            id: "user-1",
            displayName: "Alice Example",
            username: "alice",
            profilePicture: null,
          },
          metadata: {
            __typename: "TennisParticipantMetadata",
            setsWon: 2,
            sets: [
              { gamesWon: 6, tiebreakPoints: null },
              { gamesWon: 6, tiebreakPoints: null },
            ],
          },
        }),
        mockParticipant({
          __typename: "IndividualParticipant",
          id: "p2",
          participant: {
            __typename: "User",
            id: "user-2",
            displayName: "Bob Example",
            username: "bob",
            profilePicture: null,
          },
          metadata: {
            __typename: "TennisParticipantMetadata",
            setsWon: 0,
            sets: [
              { gamesWon: 3, tiebreakPoints: null },
              { gamesWon: 4, tiebreakPoints: null },
            ],
          },
        }),
      ]),
    });
    next.onFetch(
      answerGraphQL(({ field, query }) => {
        if (field === "me") return mockMeResponse();
        if (field === "game") return { data: { game } };
        if (field === "updateGameParticipants") {
          captured = query;
          return {
            data: {
              updateGameParticipants: {
                __typename: "UpdateGameParticipantsResponse",
                participants: [],
              },
            },
          };
        }
        return { data: {} };
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");

    await authenticatedPage.getByRole("button", { name: "Edit Score" }).click();
    await authenticatedPage.getByRole("button", { name: "Save Score" }).click();

    await expect.poll(() => captured).toContain("updateGameParticipants");
    await expect(
      authenticatedPage.getByText(/Cannot exceed 0 sets/),
    ).toHaveCount(0);
  });
});

test.describe("delete game confirmation", () => {
  async function openDeleteDialog(page: Page) {
    await page.goto("/en/game/game-1");
    await page.getByRole("button", { name: /more options/i }).click();
    await page.getByRole("menuitem", { name: /delete/i }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    return dialog;
  }

  test.describe("on a 320px-wide phone", () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test("keeps a 16px margin on both sides", async ({ authenticatedPage }) => {
      const dialog = await openDeleteDialog(authenticatedPage);

      const rect = await dialog.boundingBox();
      expect(rect?.x).toBeGreaterThanOrEqual(16);
      expect((rect?.x ?? 0) + (rect?.width ?? 0)).toBeLessThanOrEqual(304);
    });
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("opens without animating", async ({ authenticatedPage }) => {
      const dialog = await openDeleteDialog(authenticatedPage);

      const duration = await dialog.evaluate(
        (el) => parseFloat(getComputedStyle(el).animationDuration),
      );
      expect(duration).toBeLessThan(0.001);
    });

    test("its buttons change colour without a transition", async ({ authenticatedPage }) => {
      const dialog = await openDeleteDialog(authenticatedPage);

      const duration = await dialog
        .getByRole("button", { name: /cancel/i })
        .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration));
      expect(duration).toBeLessThan(0.001);
    });
  });
});
