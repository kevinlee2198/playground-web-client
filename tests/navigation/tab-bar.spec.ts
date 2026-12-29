import type { Page } from "@playwright/test";
import { UnreadChatsDocument } from "@/features/chat/unread-chats.generated";
import { answerChatPage, answerConversations } from "../fixtures/chat-answers";
import { serveChatEvents } from "../fixtures/chat-events";
import { test, expect } from "../fixtures/test-fixtures";
import { answerFeed, answerGames } from "../fixtures/game-list-answers";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { mockChatRoomDetail, mockChatRoomListNode, mockTextMessage } from "../fixtures/mock-data/chat";

function messagesTab(page: Page) {
  return page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Messages" });
}

test.describe("Tab Bar", () => {
  test("[CRITICAL] unauthenticated: tab bar NOT visible", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerGames(next);
    await unauthenticatedPage.goto("/en");
    await expect(
      unauthenticatedPage.getByRole("link", { name: "Feed" }),
    ).not.toBeVisible();
  });

  test("[CRITICAL] authenticated: shows all tabs", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("link", { name: "Feed" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: "Games" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: "Messages" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("link", { name: "Profile" }),
    ).toBeVisible();
  });

  test("authenticated: each tab links to correct route", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await expect(
      authenticatedPage.getByRole("link", { name: "Feed" }),
    ).toHaveAttribute("href", /\/en\/?$/);
    await expect(
      authenticatedPage.getByRole("link", { name: "Games" }),
    ).toHaveAttribute("href", /\/games/);
    await expect(
      authenticatedPage.getByRole("link", { name: "Messages" }),
    ).toHaveAttribute("href", /\/chat/);
    await expect(
      authenticatedPage.getByRole("link", { name: "Profile" }),
    ).toHaveAttribute("href", /\/user\/testuser/, { timeout: 5000 });
  });

  test("authenticated: active tab is visually highlighted", async ({
    authenticatedPage,
    next,
  }) => {
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const feedTab = authenticatedPage.getByRole("link", { name: "Feed" });
    await expect(feedTab).toBeVisible();
    await expect(feedTab).toHaveAttribute("aria-current", "page");
  });

  test("authenticated: Games is marked on a league's page and leads to the games", async ({
    authenticatedPage,
    next,
  }) => {
    answerLeague(next);
    answerSeason(next);
    answerGames(next);
    await authenticatedPage.goto("/en/league/7");
    const gamesTab = authenticatedPage
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Games" });
    await expect(gamesTab).toHaveAttribute("aria-current", "true");
    await waitUntilLive(gamesTab);

    await gamesTab.click();

    await expect(authenticatedPage).toHaveURL(/\/en\/games$/);
    await expect(authenticatedPage.locator("main a[href$='/game/game-1']")).toBeVisible();
  });

  test("Messages pressed with Ctrl opens the chats in a new tab, and the open chat stays open", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    answerChatPage(next, { rooms: [mockChatRoomListNode({ id: "room-open" })] });
    answerConversations(next, [
      {
        room: mockChatRoomDetail({ id: "room-open" }),
        messages: [mockTextMessage({ content: "Are you coming?" })],
      },
    ]);
    await page.goto("/en/chat?room=room-open");
    const message = page.getByLabel("Messages").getByText("Are you coming?");
    await expect(message).toBeVisible();

    const newTab = page.context().waitForEvent("page");
    await messagesTab(page).click({ modifiers: ["ControlOrMeta"] });

    await expect(await newTab).toHaveURL(/\/en\/chat$/);
    await expect(message).toBeVisible();
    await expect(page).toHaveURL(/\/en\/chat\?room=room-open$/);
  });

  test("the number of unread chats shows on every page and goes when they are read elsewhere", async ({
    authenticatedPage,
    next,
  }) => {
    const live = await serveChatEvents(authenticatedPage, 12);
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const messages = messagesTab(authenticatedPage);
    await expect(messages).toHaveAccessibleName("Messages, 9+ new");
    await expect(messages.getByText("9+", { exact: true })).toBeVisible();

    await authenticatedPage.getByRole("link", { name: "About", exact: true }).click();
    await expect(authenticatedPage).toHaveURL(/\/en\/resource\/about$/);
    await expect(messages).toHaveAccessibleName("Messages, 9+ new");

    const { event } = await live.subscription(UnreadChatsDocument);
    event({ chatEvents: { __typename: "ChatRoomReadEvent", unreadChatRoomCount: 0 } });
    await expect(messages).toHaveAccessibleName("Messages");
    await expect(messages).toHaveText("Messages");
  });

  test("the number does not flash for a message in the chat on the screen", async ({
    authenticatedPage,
    next,
  }) => {
    const live = await serveChatEvents(authenticatedPage);
    const room = mockChatRoomListNode({ id: "room-open" });
    const arrived = mockTextMessage({ id: "msg-arrived", content: "Are you coming?" });
    answerChatPage(next, { rooms: [room] });
    answerConversations(next, [{ room: mockChatRoomDetail({ id: "room-open" }) }]);
    await authenticatedPage.goto("/en/chat?room=room-open");
    const messages = messagesTab(authenticatedPage);
    const tab = await live.subscription(UnreadChatsDocument);

    const markedAsRead = authenticatedPage.waitForResponse((response) =>
      Boolean(response.request().postData()?.includes(arrived.id)),
    );
    tab.event({
      chatEvents: {
        __typename: "ChatMessageSentEvent",
        chatRoomId: room.id,
        unreadChatRoomCount: 1,
      },
    });
    await live.messageSent(room, arrived);
    await expect(
      authenticatedPage.getByLabel("Messages").getByText("Are you coming?"),
    ).toBeVisible();
    await expect(messages).toHaveAccessibleName("Messages");

    await markedAsRead;
    tab.event({ chatEvents: { __typename: "ChatRoomReadEvent", unreadChatRoomCount: 0 } });
    tab.event({
      chatEvents: {
        __typename: "ChatMessageSentEvent",
        chatRoomId: "room-other",
        unreadChatRoomCount: 1,
      },
    });
    await expect(messages).toHaveAccessibleName("Messages, 1 new");
  });

  test("authenticated: shows before the session arrives and does not move the page", async ({
    authenticatedPage,
  }) => {
    const sessionHeldBack = Promise.withResolvers<void>();
    await authenticatedPage.route("**/api/auth/get-session", async (route) => {
      await sessionHeldBack.promise;
      await route.continue();
    });

    const sessionRequest = authenticatedPage.waitForRequest(
      "**/api/auth/get-session",
    );
    await authenticatedPage.goto("/en/resource/about");
    await sessionRequest;

    await expect(
      authenticatedPage.getByRole("navigation", { name: "Main navigation" }),
    ).toBeVisible();
    const main = authenticatedPage.locator("#main-content");
    const before = await main.boundingBox();

    sessionHeldBack.resolve();
    await expect(
      authenticatedPage.locator('nav a[href="/en/game"]'),
    ).toBeVisible();

    expect((await main.boundingBox())?.y).toBe(before?.y);
  });
});
