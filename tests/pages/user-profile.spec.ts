import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { test, expect } from "../fixtures/test-fixtures";
import { ProfileGamesDocument } from "@/app/[locale]/user/[username]/profile-games.generated";
import { ProfilePageDocument } from "@/app/[locale]/user/[username]/profile-page.generated";
import { FollowersDocument } from "@/app/api/read/followers/followers.generated";
import { FollowingDocument } from "@/app/api/read/following/following.generated";
import { ConfirmUploadDocument } from "@/app/[locale]/upload/upload.generated";
import { NotificationsDocument } from "@/features/notifications/reads/notifications.generated";
import { SearchUsersDocument } from "@/app/api/read/search-users/search-users.generated";
import { CreateDirectMessageDocument } from "@/components/chat/actions.generated";
import {
  ApproveFollowRequestDocument,
  BlockUserDocument,
  FollowUserDocument,
  RemoveFollowerDocument,
  UnblockUserDocument,
  UnfollowUserDocument,
  UpdateUserDocument,
} from "@/components/profile/actions.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerProfileGames } from "../fixtures/game-list-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockBlockedUser } from "../fixtures/mock-data/blocked-users";
import { mockImageResource } from "../fixtures/mock-data/chat";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockFollowRequestNotification } from "../fixtures/mock-data/follow-requests";
import { mockGameCard, mockGameList, mockRecentDateOnlyGame } from "../fixtures/mock-data/game-cards";
import { mockUserRef } from "../fixtures/mock-data/games";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
import { mockOwnProfile, mockProfile } from "../fixtures/mock-data/user";
import { answerOwnProfile, answerProfile, noProfile } from "../fixtures/profile-answers";
import { answerPrivacyPage } from "../fixtures/settings-answers";
import { OTHER_USER_ID } from "../fixtures/test-ids";
import { acceptUpload, pngFile } from "../fixtures/upload-answers";

const HISTORY_GAME_ID = "profile-history-game";

const historyGames = [mockGameCard({ id: HISTORY_GAME_ID })];

function answerGamesOnlyWithAuth(next: NextFixture) {
  next.onFetch(
    answer(ProfileGamesDocument, (_variables, headers) => ({
      data: { games: mockGameList(headers.has("authorization") ? historyGames : []) },
    })),
  );
}

function answerSearchForOtherUser(next: NextFixture) {
  const person = mockFoundUser({
    id: OTHER_USER_ID,
    username: "otheruser",
    displayName: "Other User",
  });
  next.onFetch(
    answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([person]) } })),
  );
}

function answerBlock(next: NextFixture) {
  next.onFetch(
    answer(BlockUserDocument, ({ input }) => {
      expect(input).toEqual({ userId: OTHER_USER_ID });
      next.onFetch(answer(ProfilePageDocument, () => noProfile("NOT_FOUND"), { optional: true }));
      return { data: { blockUser: { __typename: "BlockUserResponse" as const } } };
    }),
  );
  answerPrivacyPage(next, [mockBlockedUser({ id: OTHER_USER_ID, displayName: "Other User" })]);
}

async function blockOtherUser(page: Page) {
  await page.getByRole("main").getByRole("button", { name: "More options" }).click();
  await page.getByRole("menuitem", { name: "Block User" }).click();
  await page
    .getByRole("alertdialog", { name: "Block Other User?" })
    .getByRole("button", { name: "Block User" })
    .click();
  await expect(page).toHaveURL(/\/en\/settings\/privacy$/);
}

function editName(page: Page) {
  return page.getByRole("main").getByRole("button", { name: "Edit display name" });
}

function personButtons(page: Page, displayName: string) {
  return [`Follow ${displayName}`, "Message", "More options"].map((name) =>
    page.getByRole("main").getByRole("button", { name, exact: true }),
  );
}

function mockFollow(id: string, displayName: string, viewerFollowsUser: boolean | null = false) {
  return {
    id: `follow-of-${id}`,
    user: {
      ...mockUserRef(id, displayName),
      viewerFollowsUser,
      userFollowsViewer: viewerFollowsUser === null ? null : false,
      viewerSentFollowRequest: null,
      canUpdate: false,
    },
  };
}

function mockFollowers(from: number, to: number) {
  return buildConnection(
    Array.from({ length: to - from + 1 }, (_, index) =>
      mockFollow(`${from + index}`, `Follower ${from + index}`),
    ),
  );
}

const firstFollowersPage = {
  ...mockFollowers(1, 20),
  pageInfo: { hasNextPage: true, endCursor: "cursor-20" },
};

async function openFollowList(page: Page, count: string) {
  const button = page.getByRole("main").getByRole("button", { name: count });
  await waitUntilLive(button);
  await button.click();
}

function countBehindDialog(page: Page, count: string) {
  return page.locator("main button", { hasText: count });
}

async function expectHiddenGameHistory(page: Page) {
  await expect(page.getByRole("heading", { name: "Game History" })).toBeVisible();
  await expect(page.getByText("Game history is hidden")).toBeVisible();
  await expect(
    page.getByText("Other User doesn't show their games on their profile."),
  ).toBeVisible();
  await expect(page.getByText("This account is private")).toHaveCount(0);
}

test.describe("User Profile Page", () => {
  test("[CRITICAL] unauthenticated: public profile renders, without buttons for a person", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfile(next);
    answerProfileGames(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(unauthenticatedPage.getByRole("heading", { name: "Other User" })).toBeVisible();
    await expect(unauthenticatedPage.getByText("@otheruser")).toBeVisible();
    await expect(unauthenticatedPage.getByText("No games yet.")).toBeVisible();
    await expect(editName(unauthenticatedPage)).toHaveCount(0);
    for (const button of personButtons(unauthenticatedPage, "Other User")) {
      await expect(button).toHaveCount(0);
    }
  });

  test("a refused direct chat shows that the person no longer follows back", async ({
    authenticatedPage,
    next,
  }) => {
    let userFollowsViewer = true;
    next.onFetch(
      answer(ProfilePageDocument, () => ({
        data: {
          user: mockProfile({
            viewerFollowsUser: true,
            userFollowsViewer,
            canSendMessage: userFollowsViewer,
          }),
        },
      })),
    );
    answerProfileGames(next);
    next.onFetch(
      answer(CreateDirectMessageDocument, () => {
        userFollowsViewer = false;
        return {
          data: {
            createDirectMessage: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    await authenticatedPage.goto("/en/user/otheruser");
    const message = authenticatedPage.getByRole("button", { name: "Message" });
    await waitUntilLive(message);

    await message.press("Enter");

    await expect(
      authenticatedPage.getByText("That's no longer possible. This page now shows the latest."),
    ).toBeVisible();
    await expect(async () => {
      await authenticatedPage.mouse.move(0, 0);
      await message.hover();
      await expect(
        authenticatedPage.getByText("This person needs to follow you before you can message them"),
      ).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(message).toBeFocused();
  });

  test("a refused direct chat shows that the follow has ended, also after going away and back", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerProfile(next, { viewerFollowsUser: true, userFollowsViewer: true, canSendMessage: true });
    answerProfileGames(next);
    next.onFetch(
      answer(CreateDirectMessageDocument, () => {
        answerProfile(next, { viewerFollowsUser: false, userFollowsViewer: true });
        return {
          data: {
            createDirectMessage: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    answerSearchForOtherUser(next);
    await page.goto("/en/search?q=other");
    const main = page.getByRole("main");
    const person = main.getByRole("link", { name: "Other User" });
    await person.click();
    const message = main.getByRole("button", { name: "Message" });
    const follow = main.getByRole("button", { name: "Follow Other User", exact: true });
    await expect(message).not.toHaveAttribute("aria-disabled", "true");
    await expect(follow).toHaveCount(0);

    await message.click();

    await expect(follow).toBeVisible();
    await expect(message).toHaveAttribute("aria-disabled", "true");

    await page.goBack();
    await person.click();

    await expect(follow).toBeVisible();
    await expect(message).toHaveAttribute("aria-disabled", "true");
    await expect(main.getByText("No games yet.")).toBeVisible();
  });

  test("following a private person who lets you in shows their games, and unfollowing hides them", async ({
    authenticatedPage: page,
    next,
  }) => {
    const hidden = {
      viewerFollowsUser: false,
      profileVisible: false,
      gameHistoryVisible: false,
      followerCount: 3,
    };
    const letIn = { viewerFollowsUser: true, followerCount: 4 };
    answerProfile(next, hidden);
    answerProfileGames(next);
    next.onFetch(
      answer(FollowUserDocument, () => {
        answerProfile(next, letIn);
        return { data: { followUser: { __typename: "FollowUserResponse" as const } } };
      }),
    );
    next.onFetch(
      answer(UnfollowUserDocument, () => {
        answerProfile(next, hidden);
        return {
          data: {
            unfollowUser: { __typename: "UnfollowUserResponse" as const, wasMutualFollow: false },
          },
        };
      }),
    );
    await page.goto("/en/user/otheruser");
    const main = page.getByRole("main");
    const notice = main.getByRole("heading", { name: "This account is private" });
    const follow = main.getByRole("button", { name: "Follow Other User", exact: true });
    const unfollow = main.getByRole("button", { name: "Unfollow Other User" });
    const followers = main.getByRole("button", { name: /Followers/ });
    await waitUntilLive(follow);
    await expect(notice).toBeVisible();

    await follow.click();

    await expect(main.getByText("No games yet.")).toBeVisible();
    await expect(notice).toHaveCount(0);
    await expect(followers).toHaveText(/^4\s*Followers$/);

    await unfollow.click();

    await expect(notice).toBeVisible();
    await expect(main.getByText("No games yet.")).toHaveCount(0);
    await expect(followers).toHaveCount(0);
    await expect(main.getByText("3", { exact: true })).toBeVisible();
    await expect(follow).toBeEnabled();
  });

  test("blocking ends in the privacy settings with the person listed, and Back skips their profile", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerProfile(next);
    answerProfileGames(next);
    answerSearchForOtherUser(next);
    answerBlock(next);
    next.onFetch(
      answer(UnblockUserDocument, ({ input }) => {
        expect(input).toEqual({ userId: OTHER_USER_ID });
        return { data: { unblockUser: { __typename: "UnblockUserResponse" as const } } };
      }),
    );
    await page.goto("/en/search?q=other");
    const main = page.getByRole("main");
    const person = main.getByRole("link", { name: "Other User" });
    await person.click();
    await blockOtherUser(page);

    const row = page.getByRole("listitem").filter({ hasText: "Other User" });
    await expect(row).toBeVisible();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await row.getByRole("button", { name: "Unblock" }).click();
    await expect(page.getByText("You haven't blocked anyone")).toBeVisible();

    await page.goBack();

    await expect(page).toHaveURL(/\/en\/search\?q=other$/);
    await expect(person).toBeVisible();
  });

  test("an earlier visit to the profile of a person blocked since does not come back with Back", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerProfile(next);
    answerProfileGames(next);
    answerSearchForOtherUser(next);
    answerBlock(next);
    await page.goto("/en/search?q=other");
    const main = page.getByRole("main");
    await main.getByRole("link", { name: "Other User" }).click();
    await expect(main.getByText("No games yet.")).toBeVisible();
    await page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "About" })
      .click();
    await expect(page).toHaveURL(/\/en\/resource\/about$/);
    await page.getByRole("navigation").getByPlaceholder("Search users…").click();
    await page.keyboard.type("other");
    await page.getByRole("option", { name: "Other User" }).click();
    await blockOtherUser(page);

    await page.goBack();
    await expect(page).toHaveURL(/\/en\/resource\/about$/);
    await page.goBack();

    await expect(page).toHaveURL(/\/en\/user\/otheruser$/);
    await expect(page.getByText("User not found")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Other User" })).toHaveCount(0);
  });

  test("[CRITICAL] authenticated own profile: renders with edit, and no Follow, Message or Block", async ({
    authenticatedPage,
    next,
  }) => {
    answerOwnProfile(next, { username: "newname", displayName: "New Name" });
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/newname");
    await expect(authenticatedPage.getByRole("heading", { name: "New Name" })).toBeVisible();
    await expect(editName(authenticatedPage)).toBeVisible();
    await expect(authenticatedPage.getByText("No games yet.")).toBeVisible();
    for (const button of personButtons(authenticatedPage, "New Name")) {
      await expect(button).toHaveCount(0);
    }
  });

  test("authenticated own profile: a new photo appears", async ({ authenticatedPage, next }) => {
    let profilePicture: ReturnType<typeof mockImageResource> | null = null;
    next.onFetch(
      answer(ProfilePageDocument, () => ({ data: { user: mockOwnProfile({ profilePicture }) } })),
    );
    answerProfileGames(next);
    acceptUpload(next);
    next.onFetch(
      answer(ConfirmUploadDocument, ({ input }) => {
        expect(input).toEqual({ resourceId: "resource-me.png" });
        profilePicture = mockImageResource();
        return { data: { confirmUpload: { __typename: "ConfirmUploadResponse" as const } } };
      }),
    );
    await authenticatedPage.route("**/test-s3-put/*", (route) => route.fulfill({ status: 200 }));
    await authenticatedPage.goto("/en/user/testuser");
    const photo = authenticatedPage.getByRole("main").getByAltText("Test User");
    const uploadPhoto = authenticatedPage.getByRole("button", { name: "Upload photo" });
    await waitUntilLive(uploadPhoto);
    await expect(photo).toHaveCount(0);

    const chooser = authenticatedPage.waitForEvent("filechooser");
    await uploadPhoto.click();
    await (await chooser).setFiles(pngFile("me.png"));
    const preview = authenticatedPage.getByRole("dialog", { name: "Upload Profile Picture" });
    await preview.getByRole("button", { name: "Upload" }).click();

    await expect(photo).toBeVisible();
    await expect(preview).toHaveCount(0);
  });

  test("a new name is entered with the keyboard alone, and shows once the page has it", async ({
    authenticatedPage: page,
    next,
  }) => {
    const pageAsked = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    answerOwnProfile(next);
    answerProfileGames(next);
    next.onFetch(
      answer(UpdateUserDocument, ({ input }) => {
        expect(input).toEqual({ displayName: "New Name" });
        next.onFetch(
          answer(ProfilePageDocument, async () => {
            pageAsked.resolve();
            await release.promise;
            return { data: { user: mockOwnProfile({ displayName: "New Name" }) } };
          }),
        );
        return { data: { updateUser: { __typename: "UpdateUserResponse" as const } } };
      }),
    );
    await page.goto("/en/user/testuser");
    const main = page.getByRole("main");
    await waitUntilLive(editName(page));

    await editName(page).press("Enter");
    const field = main.getByRole("textbox", { name: "Edit display name" });
    await expect(field).toBeFocused();
    await field.fill("New Name");
    await field.press("Enter");

    await pageAsked.promise;
    await expect(main.getByRole("button", { name: "Saving…" })).toBeVisible();
    await expect(field).toHaveValue("New Name");
    release.resolve();

    await expect(main.getByRole("heading", { name: "New Name" })).toBeVisible();
    await expect(field).toHaveCount(0);
    await expect(editName(page)).toBeFocused();
    await expect(page).toHaveTitle("New Name | Playground");
  });

  test("a biography being written outlives an answer in the bell", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerOwnProfile(next, { followerCount: 1 });
    answerProfileGames(next);
    next.onFetch(
      answer(NotificationsDocument, () => ({
        data: {
          notifications: buildConnection([mockFollowRequestNotification()]),
        },
      })),
    );
    next.onFetch(
      answer(ApproveFollowRequestDocument, () => {
        answerOwnProfile(next, { followerCount: 2 });
        return {
          data: { approveFollowRequest: { __typename: "ApproveFollowRequestResponse" as const } },
        };
      }),
    );
    await page.goto("/en/user/testuser");
    const main = page.getByRole("main");
    const editBiography = main.getByRole("button", { name: "Edit biography" });
    await waitUntilLive(editBiography);
    await editBiography.press("Enter");
    const field = main.getByRole("textbox", { name: "Edit biography" });
    await field.fill("I play on Sundays");

    await page.getByRole("button", { name: "Notifications" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Approve Alice" }).click();
    await expect(countBehindDialog(page, "2 Followers")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(field).toHaveValue("I play on Sundays");
  });

  test("on a phone one very long word in a name or a biography, shown or edited, does not widen the page", async ({
    authenticatedPage: page,
    next,
  }) => {
    const displayName = "W".repeat(50);
    const biography = "x".repeat(480);
    const widthOutOfView = () =>
      page.locator("html").evaluate((html) => html.scrollWidth - html.clientWidth);
    await page.setViewportSize({ width: 375, height: 667 });
    answerProfileGames(next);
    answerProfile(next, { displayName, biography });
    await page.goto("/en/user/otheruser");
    await expect(page.getByText(biography)).toBeVisible();
    expect(await widthOutOfView()).toBe(0);

    answerOwnProfile(next, { displayName, biography });
    await page.goto("/en/user/testuser");
    const editBiography = page.getByRole("button", { name: "Edit biography" });
    await waitUntilLive(editBiography);
    expect(await widthOutOfView()).toBe(0);
    await editBiography.press("Enter");
    await expect(page.getByRole("textbox", { name: "Edit biography" })).toHaveValue(biography);
    expect(await widthOutOfView()).toBe(0);
  });

  for (const width of [375, 1280]) {
    test(`at ${width}px the field of an empty biography is as wide as that of a long one, and higher than one line`, async ({
      authenticatedPage: page,
      next,
    }) => {
      await page.setViewportSize({ width, height: 667 });
      answerOwnProfile(next, { biography: null });
      answerProfileGames(next);
      await page.goto("/en/user/testuser");
      const editBiography = page.getByRole("button", { name: "Edit biography" });
      await waitUntilLive(editBiography);
      await editBiography.press("Enter");
      const field = page.getByRole("textbox", { name: "Edit biography" });
      const whenEmpty = (await field.boundingBox())!;

      await field.fill("word ".repeat(100));

      expect((await field.boundingBox())!.width).toBe(whenEmpty.width);
      expect(whenEmpty.height).toBeGreaterThanOrEqual(64);
    });
  }

  test("on a phone a long biography scrolls in its own field, with its count and Save in view", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    answerOwnProfile(next, { biography: "word ".repeat(1200).trim() });
    answerProfileGames(next);
    await page.goto("/en/user/testuser");
    const editBiography = page.getByRole("button", { name: "Edit biography" });
    await waitUntilLive(editBiography);
    await editBiography.press("Enter");

    const field = page.getByRole("textbox", { name: "Edit biography" });
    await expect.soft(field).toBeInViewport({ ratio: 1 });
    await expect.soft(page.getByText("5,999 / 6,000")).toBeInViewport({ ratio: 1 });
    await expect.soft(page.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
  });

  test("authenticated other profile: renders with Follow, Message and Block, and no edit", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next);
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(authenticatedPage.getByRole("heading", { name: "Other User" })).toBeVisible();
    await expect(authenticatedPage.getByText("No games yet.")).toBeVisible();
    for (const button of personButtons(authenticatedPage, "Other User")) {
      await expect(button).toBeVisible();
    }
    await expect(editName(authenticatedPage)).toHaveCount(0);
  });

  test("the person is read once for the page and its title", async ({
    authenticatedPage,
    next,
  }) => {
    const asked: string[] = [];
    next.onFetch(
      answer(ProfilePageDocument, ({ username }) => {
        asked.push(username);
        return { data: { user: mockProfile() } };
      }),
    );
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(authenticatedPage.getByText("No games yet.")).toBeVisible();
    await expect(authenticatedPage).toHaveTitle("Other User | Playground");
    expect(asked).toEqual(["otheruser"]);
  });

  test("a hidden person looks like a missing one, and the page never names them", async ({
    authenticatedPage,
    next,
  }) => {
    next.onFetch(
      answer(ProfilePageDocument, ({ username }, headers) =>
        username === "otheruser" && !headers.has("authorization")
          ? { data: { user: mockProfile() } }
          : noProfile("NOT_FOUND"),
      ),
    );

    for (const username of ["otheruser", "doesnotexist"]) {
      const response = await authenticatedPage.goto(`/en/user/${username}`);
      await expect(authenticatedPage.getByText("User not found")).toBeVisible();
      await expect(authenticatedPage).toHaveTitle("Profile | Playground");
      expect((await response!.text()).includes("Other User")).toBe(false);
    }
  });

  test("a profile that could not be loaded offers to try again, and loads", async ({
    unauthenticatedPage,
    next,
  }) => {
    let backendDown = true;
    next.onFetch(
      answer(ProfilePageDocument, () =>
        backendDown ? noProfile("INTERNAL_ERROR") : { data: { user: mockProfile() } },
      ),
    );
    answerProfileGames(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    const failure = unauthenticatedPage.getByRole("heading", { name: "This page couldn't load." });
    await expect(failure).toBeVisible();
    await expect(unauthenticatedPage.getByText("User not found")).toHaveCount(0);

    backendDown = false;
    await unauthenticatedPage.getByRole("button", { name: "Try again" }).click();

    await expect(unauthenticatedPage.getByRole("heading", { name: "Other User" })).toBeVisible();
    await expect(unauthenticatedPage.getByText("No games yet.")).toBeVisible();
    await expect(failure).toHaveCount(0);
  });

  test("[CRITICAL] profile not found: shows 404", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(answer(ProfilePageDocument, () => noProfile("NOT_FOUND")));
    await unauthenticatedPage.goto("/en/user/doesnotexist");
    await expect(unauthenticatedPage.getByText("404")).toBeVisible();
    await expect(
      unauthenticatedPage.getByText("User not found"),
    ).toBeVisible();
  });

  test("game history section renders", async ({ unauthenticatedPage, next }) => {
    answerProfile(next);
    answerProfileGames(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(
      unauthenticatedPage.getByText(/game.*history|recent.*games/i).first(),
    ).toBeVisible();
  });

  test("game history is fetched as the signed-in viewer", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next);
    answerGamesOnlyWithAuth(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(
      authenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
  });

  test("game history is fetched anonymously when signed out", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfile(next);
    answerGamesOnlyWithAuth(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(unauthenticatedPage.getByText("No games yet.")).toBeVisible();
  });

  test("a game history that could not be loaded offers to try again, and loads", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfile(next);
    let backendDown = true;
    next.onFetch(
      answer(ProfileGamesDocument, () =>
        backendDown
          ? new Response(null, { status: 503 })
          : { data: { games: mockGameList(historyGames) } },
      ),
    );
    await unauthenticatedPage.goto("/en/user/otheruser");
    const retry = unauthenticatedPage.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await expect(unauthenticatedPage.getByText("No games yet.")).toHaveCount(0);

    backendDown = false;
    await retry.click();

    await expect(
      unauthenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Game History" }),
    ).toBeFocused();
  });

  test("game history that came with an error is shown", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfile(next);
    next.onFetch(
      answer(ProfileGamesDocument, () => ({
        data: { games: mockGameList(historyGames) },
        errors: [
          {
            message: "part of it failed",
            locations: [],
            path: ["games", "edges", 0, "node", "place"],
            extensions: { classification: "INTERNAL_ERROR" },
          },
        ],
      })),
    );
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expect(
      unauthenticatedPage.locator(`main a[href$='/game/${HISTORY_GAME_ID}']`),
    ).toBeVisible();
  });

  test("hidden game history: signed out sees the hidden state and games is never requested", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfile(next, { gameHistoryVisible: false });
    await unauthenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(unauthenticatedPage);
  });

  test("hidden game history: signed in as someone else sees the hidden state and games is never requested", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, { gameHistoryVisible: false });
    await authenticatedPage.goto("/en/user/otheruser");
    await expectHiddenGameHistory(authenticatedPage);
  });

  test("private-gated profile shows the private notice, not the hidden game history", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, { profileVisible: false, gameHistoryVisible: false });
    await authenticatedPage.goto("/en/user/otheruser");
    await expect(
      authenticatedPage.getByText("This account is private"),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByText("Game history is hidden"),
    ).toHaveCount(0);
  });

  test("a list that turned private after the page loaded looks like a missing person, with no retry", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, { followerCount: 3 });
    next.onFetch(answer(FollowersDocument, () => ({ data: { user: { followers: null } } })));
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await openFollowList(authenticatedPage, "3 Followers");
    const dialog = authenticatedPage.getByRole("dialog", { name: "Followers" });
    await expect(dialog.getByText("User not found")).toBeVisible();
    await expect(dialog.getByText("This account is private")).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Try again" })).toHaveCount(0);
  });

  test("a visitor opens the followers of a public profile", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerProfile(next, { followerCount: 1 });
    next.onFetch(
      answer(FollowersDocument, ({ userId }, headers) => {
        expect(userId).toBe(OTHER_USER_ID);
        expect(headers.has("authorization")).toBe(false);
        return {
          data: {
            user: { followers: buildConnection([mockFollow("11", "Ada Lovelace", null)]) },
          },
        };
      }),
    );
    answerProfileGames(next);
    await unauthenticatedPage.goto("/en/user/otheruser");
    await openFollowList(unauthenticatedPage, "1 Followers");
    const dialog = unauthenticatedPage.getByRole("dialog", { name: "Followers" });
    await expect(dialog.getByRole("link", { name: "Ada Lovelace" })).toBeVisible();
    await expect(dialog.getByRole("button", { name: /follow/i })).toHaveCount(0);
  });

  test("a follower pressed with Ctrl opens in a new tab and leaves the followers open", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerProfile(next, { followerCount: 1 });
    next.onFetch(
      answer(FollowersDocument, () => ({
        data: { user: { followers: buildConnection([mockFollow("11", "Ada Lovelace", null)]) } },
      })),
    );
    answerProfileGames(next);
    await page.goto("/en/user/otheruser");
    await openFollowList(page, "1 Followers");
    const dialog = page.getByRole("dialog", { name: "Followers" });
    const links = dialog.getByRole("link");
    await expect(links).toHaveCount(2);

    for (const link of await links.all()) {
      const opened = page.context().waitForEvent("page");
      await link.click({ modifiers: ["ControlOrMeta"] });
      await expect(await opened).toHaveURL(/\/en\/user\/ada$/);
      await expect(dialog).toBeVisible();
    }

    await links.last().click();
    await expect(page).toHaveURL(/\/en\/user\/ada$/);
    await expect(dialog).toHaveCount(0);
  });

  test("the end of the box loads more followers, and following one does not wait for them", async ({
    authenticatedPage,
    next,
  }) => {
    const nextPagesAsked: string[] = [];
    const release = Promise.withResolvers<void>();
    answerProfile(next, { followerCount: 23 });
    next.onFetch(
      answer(FollowUserDocument, ({ input }) => {
        expect(input).toEqual({ userId: "20" });
        return { data: { followUser: { __typename: "FollowUserResponse" as const } } };
      }),
    );
    next.onFetch(
      answer(FollowersDocument, async ({ after }) => {
        if (after) {
          nextPagesAsked.push(after);
          await release.promise;
          return { data: { user: { followers: mockFollowers(21, 23) } } };
        }
        return { data: { user: { followers: firstFollowersPage } } };
      }),
    );
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await openFollowList(authenticatedPage, "23 Followers");
    const dialog = authenticatedPage.getByRole("dialog", { name: "Followers" });
    await expect(dialog.getByRole("listitem")).toHaveCount(20);
    expect(nextPagesAsked).toEqual([]);

    await dialog
      .locator("[data-slot=scroll-area-viewport]")
      .evaluate((box) => box.scrollTo(0, box.scrollHeight));
    await expect.poll(() => nextPagesAsked).toEqual(["cursor-20"]);
    await dialog.getByRole("button", { name: "Follow Follower 20" }).click();
    await expect(dialog.getByRole("button", { name: "Unfollow Follower 20" })).toBeEnabled();

    release.resolve();
    await expect(dialog.getByRole("link", { name: "Follower 23" })).toBeAttached();
    await expect(dialog.getByRole("listitem")).toHaveCount(23);
    expect(nextPagesAsked).toHaveLength(1);
  });

  test("the Tab key alone reaches the followers of the next page", async ({
    authenticatedPage,
    next,
  }) => {
    answerProfile(next, { followerCount: 21 });
    next.onFetch(
      answer(FollowersDocument, ({ after }) => ({
        data: { user: { followers: after ? mockFollowers(21, 21) : firstFollowersPage } },
      })),
    );
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/otheruser");
    await openFollowList(authenticatedPage, "21 Followers");
    const dialog = authenticatedPage.getByRole("dialog", { name: "Followers" });
    await expect(dialog.getByRole("listitem")).toHaveCount(20);

    await dialog.getByRole("button", { name: "Follow Follower 1", exact: true }).focus();
    const lastFollow = dialog.getByRole("button", { name: "Follow Follower 20" });
    const tabStopsInARow = 3;
    for (let tabs = 0; tabs < 19 * tabStopsInARow; tabs++) {
      await authenticatedPage.keyboard.press("Tab");
    }

    await expect(dialog.getByRole("listitem")).toHaveCount(21);
    await expect(lastFollow).toBeFocused();
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("a follower's buttons are inside the window", async ({ authenticatedPage, next }) => {
      answerOwnProfile(next, { followerCount: 1 });
      next.onFetch(
        answer(FollowersDocument, () => {
          const ada = mockFollow("11", "Ada Lovelace");
          return {
            data: {
              user: {
                followers: buildConnection([
                  { ...ada, user: { ...ada.user, userFollowsViewer: true } },
                ]),
              },
            },
          };
        }),
      );
      answerProfileGames(next);
      await authenticatedPage.goto("/en/user/testuser");
      await openFollowList(authenticatedPage, "1 Followers");
      const dialog = authenticatedPage.getByRole("dialog", { name: "Followers" });
      await expect(dialog.getByRole("button", { name: "Follow Ada Lovelace" })).toBeInViewport({
        ratio: 1,
      });
      await expect(
        dialog.getByRole("button", { name: "More options for Ada Lovelace" }),
      ).toBeInViewport({ ratio: 1 });
    });
  });

  test("a logged date-only history card shows its day without relative wording", async ({
    authenticatedPage,
    next,
  }) => {
    const { day, cardDate, game } = mockRecentDateOnlyGame();
    answerProfile(next);
    answerProfileGames(next, [game]);
    await authenticatedPage.goto("/en/user/otheruser");
    const card = authenticatedPage.locator("main a[href$='/game/game-logged-1']");
    await expect(card.locator(`time[datetime="${day}"]`)).toHaveText(cardDate);
    await expect(card).not.toContainText(/ago|just now/i);
  });

  test("on your own Following list, a row unfollows and follows again with the mouse and the keyboard", async ({
    authenticatedPage,
    next,
  }) => {
    const unfollowMayAnswer = Promise.withResolvers<void>();
    let followingCount = 1;
    next.onFetch(
      answer(ProfilePageDocument, () => ({ data: { user: mockOwnProfile({ followingCount }) } })),
    );
    next.onFetch(
      answer(UnfollowUserDocument, async () => {
        await unfollowMayAnswer.promise;
        followingCount = 0;
        return {
          data: {
            unfollowUser: { __typename: "UnfollowUserResponse" as const, wasMutualFollow: false },
          },
        };
      }),
    );
    next.onFetch(
      answer(FollowUserDocument, () => {
        followingCount = 1;
        return { data: { followUser: { __typename: "FollowUserResponse" as const } } };
      }),
    );
    next.onFetch(
      answer(FollowingDocument, () => ({
        data: { user: { following: buildConnection([mockFollow("11", "Ada", true)]) } },
      })),
    );
    answerProfileGames(next);
    await authenticatedPage.goto("/en/user/testuser");
    await openFollowList(authenticatedPage, "1 Following");
    const dialog = authenticatedPage.getByRole("dialog", { name: "Following" });
    const unfollow = dialog.getByRole("button", { name: "Unfollow Ada" });
    const follow = dialog.getByRole("button", { name: "Follow Ada" });

    await unfollow.click();
    await expect(unfollow).toBeDisabled();
    await expect(unfollow).toHaveCSS("cursor", "not-allowed");
    await expect(unfollow).toHaveAttribute("aria-pressed", "true");
    unfollowMayAnswer.resolve();
    await expect(follow).toHaveAttribute("aria-pressed", "false");
    await expect(dialog.getByRole("link", { name: "Ada" })).toBeVisible();
    await expect(countBehindDialog(authenticatedPage, "0 Following")).toBeVisible();

    await follow.click();
    await expect(unfollow).toHaveAttribute("aria-pressed", "true");
    await expect(countBehindDialog(authenticatedPage, "1 Following")).toBeVisible();

    await unfollow.press("Enter");
    await expect(follow).toBeEnabled();
    await expect(follow).toBeFocused();
    await expect(dialog.getByRole("link", { name: "Ada" })).toBeVisible();

    await authenticatedPage.keyboard.press("Enter");
    await expect(unfollow).toBeEnabled();
    await expect(unfollow).toBeFocused();
    await expect(unfollow).toHaveAttribute("aria-pressed", "true");
  });

  for (const { device, press } of [
    { device: "the keyboard", press: (control: Locator) => control.press("Enter") },
    { device: "the mouse", press: (control: Locator) => control.click() },
  ]) {
    for (const { speed, isMenuStillClosing } of [
      { speed: "before its menu has closed", isMenuStillClosing: true },
      { speed: "after its menu has closed", isMenuStillClosing: false },
    ]) {
      test(`a follower removed with ${device}, gone ${speed}, leaves the focus in the list, and the count behind it follows`, async ({
        authenticatedPage: page,
        next,
      }) => {
        let followerCount = 3;
        let mayAnswer = Promise.withResolvers<void>();
        next.onFetch(
          answer(ProfilePageDocument, () => ({
            data: { user: mockOwnProfile({ followerCount }) },
          })),
        );
        next.onFetch(
          answer(RemoveFollowerDocument, async () => {
            await mayAnswer.promise;
            followerCount -= 1;
            return { data: { removeFollower: { __typename: "RemoveFollowerResponse" as const } } };
          }),
        );
        next.onFetch(
          answer(FollowersDocument, () => ({
            data: {
              user: {
                followers: buildConnection([
                  mockFollow("11", "Ada"),
                  mockFollow("12", "Grace"),
                  mockFollow("13", "Edith"),
                ]),
              },
            },
          })),
        );
        answerProfileGames(next);
        await page.goto("/en/user/testuser");
        await openFollowList(page, "3 Followers");
        const dialog = page.getByRole("dialog", { name: "Followers" });
        const menuButton = (name: string) =>
          dialog.getByRole("button", { name: `More options for ${name}` });
        const menu = page.getByRole("menu");
        if (isMenuStillClosing) {
          await page.addStyleTag({
            content: "[role=menu][data-closed] { animation-duration: 60s !important; }",
          });
        }

        async function remove(name: string) {
          mayAnswer = Promise.withResolvers<void>();
          await press(menuButton(name));
          await press(menu.getByRole("menuitem", { name: "Remove" }));
          if (isMenuStillClosing) await expect(menu).toHaveAttribute("data-closed");
          else await expect(menu).toHaveCount(0);
          mayAnswer.resolve();
          await expect(dialog.getByRole("link", { name })).toHaveCount(0);
        }

        await remove("Ada");
        await expect(menuButton("Grace")).toBeFocused();
        await expect(countBehindDialog(page, "2 Followers")).toBeVisible();

        await remove("Edith");
        await expect(menuButton("Grace")).toBeFocused();

        await remove("Grace");
        await expect(dialog.getByRole("heading", { name: "Followers" })).toBeFocused();
        await expect(countBehindDialog(page, "0 Followers")).toBeVisible();
      });
    }
  }
});
