import type { Page } from "@playwright/test";
import { ChatEventsDocument } from "@/hooks/chat-events.generated";
import { UnreadChatsDocument } from "@/hooks/unread-chats.generated";
import { answerChatPage, answerConversations } from "../fixtures/chat-answers";
import { test, expect } from "../fixtures/test-fixtures";
import { answerFeed, answerPublicHome } from "../fixtures/game-list-answers";
import { firstEvent, serveLiveEvents } from "../fixtures/live-events";
import { mockChatRoomDetail, mockChatRoomListNode, mockTextMessage } from "../fixtures/mock-data/chat";

function messagesTab(page: Page) {
  return page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Messages" });
}

function serveUnreadChats(page: Page, unreadChatRoomCount: number) {
  return serveLiveEvents(page, [
    firstEvent(ChatEventsDocument, { chatEvents: { __typename: "ChatEventsStartedEvent" } }),
    firstEvent(UnreadChatsDocument, {
      chatEvents: { __typename: "ChatEventsStartedEvent", unreadChatRoomCount },
    }),
  ]);
}

test.describe("Tab Bar", () => {
  test("[CRITICAL] unauthenticated: tab bar NOT visible", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerPublicHome(next);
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

  test("the number of unread chats shows on every page and goes when they are read elsewhere", async ({
    authenticatedPage,
    next,
  }) => {
    const live = await serveUnreadChats(authenticatedPage, 12);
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
    const live = await serveUnreadChats(authenticatedPage, 0);
    const room = mockChatRoomListNode({ id: "room-open" });
    const arrived = mockTextMessage({ id: "msg-arrived", content: "Are you coming?" });
    answerChatPage(next, { rooms: [room] });
    answerConversations(next, [{ room: mockChatRoomDetail({ id: "room-open" }) }]);
    await authenticatedPage.goto("/en/chat?room=room-open");
    const messages = messagesTab(authenticatedPage);
    const tab = await live.subscription(UnreadChatsDocument);
    const chat = await live.subscription(ChatEventsDocument);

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
    chat.event({
      chatEvents: {
        __typename: "ChatMessageSentEvent",
        chatRoomId: room.id,
        chatRoom: { ...room, lastMessage: arrived },
        chatMessage: arrived,
      },
    });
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
