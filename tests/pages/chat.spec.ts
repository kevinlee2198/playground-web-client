import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";

import { ViewerIdDocument } from "@/components/auth/viewer-id.generated";
import { ChatMessagesDocument } from "@/app/api/read/chat-messages/chat-messages.generated";
import { ChatRoomDocument } from "@/app/api/read/chat-room/chat-room.generated";
import { ChatRoomMembersDocument } from "@/app/api/read/chat-room-members/chat-room-members.generated";
import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { ChatRoomsDocument } from "@/app/api/read/chat-rooms/chat-rooms.generated";
import { MutualFollowsDocument } from "@/app/api/read/mutual-follows/mutual-follows.generated";
import { SearchUsersDocument } from "@/app/api/read/search-users/search-users.generated";
import {
  CreateDirectMessageDocument,
  DeleteChatMessageDocument,
  LeaveChatRoomDocument,
  RemoveChatRoomMemberDocument,
  SendChatMessageDocument,
  UpdateChatRoomMemberRoleDocument,
} from "@/components/chat/actions.generated";
import type { ChatMessageFragment } from "@/components/chat/message-list.generated";
import type { ChatRoomRole } from "@/graphql/enums.generated";
import { ChatEventsDocument } from "@/hooks/chat-events.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { waitUntilLive } from "../fixtures/live-control";
import { serveChatEvents } from "../fixtures/chat-events";
import { expectToKeepFocus } from "../fixtures/focus";
import { openWithoutSession } from "../fixtures/sign-in-state";
import {
  answerChatPage,
  answerConversations,
  answerMarkingAsRead,
  answerSending,
  messagesPage,
} from "../fixtures/chat-answers";
import { answerFeed } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { buildConnection } from "../fixtures/mock-data/connection";
import {
  CHAT_CURRENT_USER,
  CHAT_OTHER_USER,
  mockChatRoomDetail,
  mockChatRoomListNode,
  mockChatRoomMember,
  mockTextMessage,
} from "../fixtures/mock-data/chat";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
import { acceptUpload, pngFile } from "../fixtures/upload-answers";
import { answerViewer } from "../fixtures/viewer-answers";

function failSending(next: NextFixture) {
  next.onFetch(answer(SendChatMessageDocument, () => new Response(null, { status: 500 })));
}

const firstGroup = { __typename: "GroupChatRoom", id: "room-first", name: "First Group" } as const;

const firstOfTwoPages = () => ({
  data: {
    chatRooms: {
      ...buildConnection([mockChatRoomListNode(firstGroup)]),
      pageInfo: { hasNextPage: true, endCursor: "cursor-first" },
    },
  },
});

const lastPage = () => ({
  data: {
    chatRooms: buildConnection([
      mockChatRoomListNode({ __typename: "GroupChatRoom", id: "room-second", name: "Second Group" }),
    ]),
  },
});

const mutualFollows = Array.from({ length: 52 }, (_, i) => ({
  id: `follow-${i + 1}`,
  username: `player${i + 1}`,
  displayName: `Player ${i + 1}`,
  profilePicture: null,
}));

const firstFiftyMutualFollows = {
  ...buildConnection(mutualFollows.slice(0, 50)),
  pageInfo: { hasNextPage: true, endCursor: "cursor-50" },
};

function minutesAfter(isoDate: string, minutes: number): string {
  return new Date(Date.parse(isoDate) + minutes * 60 * 1000).toISOString();
}

function chatNumber(place: number) {
  return mockChatRoomListNode({
    __typename: "GroupChatRoom",
    id: `room-${place}`,
    name: `Chat number ${place}`,
    lastMessageDate: minutesAfter("2025-06-10T14:00:00Z", -place),
  });
}

function greetingIn({ id, name }: { id: string; name: string }) {
  return {
    room: mockChatRoomDetail({ __typename: "GroupChatRoom", id, name }),
    messages: [mockTextMessage({ content: `Hello from ${name}` })],
  };
}

function messageIn(page: Page, roomName: string) {
  return page.getByLabel("Messages").getByText(`Hello from ${roomName}`, { exact: true });
}

function roomInList(page: Page, roomName: string) {
  return page
    .getByRole("button")
    .filter({ has: page.getByRole("heading", { level: 3, name: roomName, exact: true }) });
}

function focusedAround(page: Page, inside: Locator) {
  return page.locator("div:focus").filter({ has: inside });
}

async function marking(page: Page, { id }: ChatMessageFragment) {
  const response = await page.waitForResponse((response) =>
    Boolean(response.request().postData()?.includes(`"messageId":"${id}"`)),
  );
  expect(await response.text()).toContain('"kind":"worked"');
}

async function goToTheFeed(page: Page) {
  await page.getByRole("link", { name: "Feed", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Activity Feed" })).toBeVisible();
}

function serveRoomWithOlderHistory(next: NextFixture) {
  const initialMessages = Array.from({ length: 40 }, (_, i) =>
    mockTextMessage({
      id: `msg-${i}`,
      createdDate: minutesAfter("2025-06-10T14:00:00Z", i * 2),
      content: `Message number ${i}`,
      user: CHAT_OTHER_USER,
    }),
  );

  const olderMessages = Array.from({ length: 10 }, (_, i) =>
    mockTextMessage({
      id: `msg-old-${i}`,
      createdDate: minutesAfter("2025-06-10T12:00:00Z", i * 2),
      content: `Older message number ${i}`,
      user: CHAT_OTHER_USER,
    }),
  );

  answerChatPage(next, { rooms: [mockChatRoomListNode({ id: "room-scroll-preserve" })] });
  const olderPageGate = Promise.withResolvers<void>();
  answerConversations(next, [
    {
      room: mockChatRoomDetail({ id: "room-scroll-preserve" }),
      messages: initialMessages,
      older: olderPageGate.promise.then(() => olderMessages),
    },
  ]);
  return olderPageGate;
}

function waitForAnimationFrames(viewport: Locator, count: number) {
  return viewport.evaluate(async (_, frames) => {
    for (let frame = 0; frame < frames; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  }, count);
}

async function openChatUntilRead(page: Page, roomId: string) {
  const readsOnOpeningAndOnGoingLive = 2;
  let reads = 0;
  await Promise.all([
    page.waitForResponse((response) => {
      if (response.url().includes("/api/read/chat-messages?")) reads += 1;
      return reads === readsOnOpeningAndOnGoingLive;
    }),
    page.goto(`/en/chat?room=${roomId}`),
  ]);
}

async function openRoomWithOlderHistory(page: Page) {
  await openChatUntilRead(page, "room-scroll-preserve");
  await expect(page.getByText("Message number 39")).toBeVisible();

  const viewport = page.locator('[data-slot="message-scroller-viewport"]');
  await expect(viewport).toBeVisible();
  await expect(viewport).toHaveAttribute("data-scrollable", /start/);
  await waitForAnimationFrames(viewport, 2);
  return viewport;
}

async function expectPlaceKeptWhenOlderHistoryLoads(
  page: Page,
  viewport: Locator,
  olderPageGate: PromiseWithResolvers<void>,
) {
  await expect(viewport).not.toHaveAttribute("data-scrollable", /start/);

  const snapshot = await viewport.evaluate((el) => ({
    before: el.scrollHeight - el.scrollTop,
    olderAlreadyRendered: Array.from(
      el.querySelectorAll('[data-slot="message-scroller-item"]'),
    ).some((item) => item.textContent?.includes("Older message number 9")),
  }));
  expect(snapshot.olderAlreadyRendered).toBe(false);

  olderPageGate.resolve();
  await expect(page.getByText("Older message number 9")).toBeVisible();
  await waitForAnimationFrames(viewport, 3);

  const after = await viewport.evaluate(
    (el) => el.scrollHeight - el.scrollTop,
  );
  expect(Math.abs(after - snapshot.before)).toBeLessThanOrEqual(100);
}

function distanceFromTop(viewport: Locator) {
  return viewport.evaluate((el) => el.scrollTop);
}

function distanceFromEnd(viewport: Locator) {
  return viewport.evaluate(
    (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
  );
}

const WHOLE_PIXEL_ROUNDING_OF_SCROLL_METRICS = 1;

async function expectReaderAtTheEnd(viewport: Locator) {
  expect(Math.abs(await distanceFromEnd(viewport))).toBeLessThan(
    WHOLE_PIXEL_ROUNDING_OF_SCROLL_METRICS,
  );
}

async function scrollUpWithTheWheel(viewport: Locator, pixels: number) {
  await viewport.evaluate((el, distance) => {
    el.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true }));
    el.scrollTop -= distance;
    el.dispatchEvent(new Event("scroll"));
  }, pixels);
  await waitForAnimationFrames(viewport, 2);
}

async function typeAndSend(page: Page, text: string) {
  await page.getByPlaceholder("Type a message…").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

async function openOwnMessageOnAPhone(page: Page, next: NextFixture, content: string) {
  answerChatPage(next, { rooms: [mockChatRoomListNode({ id: "room-own" })] });
  answerConversations(next, [
    {
      room: mockChatRoomDetail({ id: "room-own" }),
      messages: [mockTextMessage({ content, user: CHAT_CURRENT_USER })],
    },
  ]);
  await page.setViewportSize({ width: 375, height: 667 });
  await openChatUntilRead(page, "room-own");
}

async function editOwnMessage(page: Page, content: string) {
  const messages = page.getByLabel("Messages");
  await messages.getByRole("button", { name: "More options" }).press("Enter");
  await page.getByRole("menuitem", { name: "Edit" }).press("Enter");
  const edit = messages.getByRole("textbox");
  await expect(edit).toHaveValue(content);
  return edit;
}

async function pressHomeRightAfterTheNextAutomaticScroll(
  viewport: Locator,
  firstSmoothScrollStep: number,
) {
  await viewport.evaluate((el, step) => {
    el.scrollTo = ((options?: ScrollToOptions) => {
      Reflect.deleteProperty(el, "scrollTo");
      el.scrollTo(options);
      queueMicrotask(() => {
        el.setAttribute(
          "data-autoscrolling-before-home",
          String(el.hasAttribute("data-autoscrolling")),
        );
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
        el.setAttribute(
          "data-autoscrolling-after-home",
          String(el.hasAttribute("data-autoscrolling")),
        );
        el.scrollTop -= step;
      });
    }) as typeof el.scrollTo;
  }, firstSmoothScrollStep);
}

async function padNewestMessage(viewport: Locator, pixels: number) {
  await viewport.evaluate((el, extra) => {
    const messages = el.querySelectorAll<HTMLElement>(
      '[data-slot="message-scroller-item"]',
    );
    messages[messages.length - 1].style.paddingBottom = `${extra}px`;
  }, pixels);
  await waitForAnimationFrames(viewport, 4);
}

test.describe("Chat Page", () => {
  test.beforeEach(async ({ page }) => {
    await serveChatEvents(page);
  });

  test("[CRITICAL] unauthenticated: asks to sign in, at the same address", async ({
    unauthenticatedPage,
  }) => {
    await openWithoutSession(unauthenticatedPage, "/en/chat");
  });

  test("[CRITICAL] authenticated: chat layout renders", async ({
    authenticatedPage,
    next,
  }) => {
    answerChatPage(next);
    await authenticatedPage.goto("/en/chat");
    await expect(authenticatedPage).toHaveURL(/\/en\/chat/);
    await expect(authenticatedPage.locator("body")).toBeVisible();
    await expect(authenticatedPage.getByText(CHAT_OTHER_USER.displayName)).toBeVisible();
  });

  test("authenticated: error state when rooms fail to load", async ({
    authenticatedPage,
    next,
  }) => {
    answerViewer(next);
    next.onFetch(answer(ChatRoomsDocument, () => new Response(null, { status: 500 })));
    await authenticatedPage.goto("/en/chat");
    await expect(
      authenticatedPage.getByRole("heading", { level: 1, name: "This page couldn't load." }),
    ).toBeVisible();
    await expect(authenticatedPage.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("loads more chats after Try again when they couldn't load", async ({
    authenticatedPage,
    next,
  }) => {
    let firstPageRequests = 0;
    let requests = 0;
    answerViewer(next);
    next.onFetch(
      answer(ChatRoomsDocument, ({ after }) => {
        if (!after) {
          firstPageRequests += 1;
          return firstOfTwoPages();
        }
        requests += 1;
        return requests === 1 ? new Response(null, { status: 500 }) : lastPage();
      }),
    );

    await authenticatedPage.goto("/en/chat");
    const retry = authenticatedPage.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await expect.poll(() => firstPageRequests).toBe(2);
    await retry.press("Enter");

    await expect(authenticatedPage.getByRole("button", { name: /Second Group/ })).toBeVisible();
    await expect(authenticatedPage.locator("#chat-room-first")).toBeFocused();
    expect(requests).toBe(2);
  });

  test("scrolling to the end of the chats brings the next ones", async ({
    authenticatedPage,
    next,
  }) => {
    answerViewer(next);
    next.onFetch(
      answer(ChatRoomsDocument, ({ after }) => ({
        data: {
          chatRooms: after
            ? buildConnection([chatNumber(21)])
            : {
                ...buildConnection(Array.from({ length: 20 }, (_, i) => chatNumber(i + 1))),
                pageInfo: { hasNextPage: true, endCursor: "cursor-20" },
              },
        },
      })),
    );

    await authenticatedPage.goto("/en/chat");
    const newest = authenticatedPage.getByRole("heading", { name: "Chat number 1", exact: true });
    await newest.hover();
    const last = authenticatedPage.getByRole("heading", {
      name: "Chat number 21",
      exact: true,
    });
    await expect(async () => {
      await authenticatedPage.mouse.wheel(0, 2000);
      await expect(last).toBeInViewport({ timeout: 500 });
    }).toPass();
  });

  test("a message for a chat in view further down leaves the list where it is", async ({
    authenticatedPage,
    next,
  }) => {
    const events = await serveChatEvents(authenticatedPage);
    answerChatPage(next, {
      rooms: [
        ...Array.from({ length: 19 }, (_, i) => chatNumber(i + 1)),
        mockChatRoomListNode({
          id: "room-scroll-preserve",
          lastMessageDate: minutesAfter("2025-06-10T14:00:00Z", -20),
        }),
      ],
    });

    await authenticatedPage.goto("/en/chat");
    await waitUntilLive(authenticatedPage.getByRole("button", { name: /Chat number 1\b/ }));
    const list = authenticatedPage.locator('[data-slot="scroll-area-viewport"]');
    const moving = roomInList(authenticatedPage, CHAT_OTHER_USER.displayName);
    await moving.scrollIntoViewIfNeeded();
    await waitForAnimationFrames(list, 2);
    const before = await distanceFromTop(list);
    expect(before).toBeGreaterThan(0);
    await events.messageSent(
      mockChatRoomListNode({ id: "room-scroll-preserve" }),
      mockTextMessage({ content: "Up to the top" }),
    );

    await expect(authenticatedPage.getByText("Up to the top")).toHaveCount(1);
    await waitForAnimationFrames(list, 2);
    expect(await distanceFromTop(list)).toBe(before);
  });

  test("picking a chat does not read the page again and leaves the list where it is", async ({
    authenticatedPage,
    next,
  }) => {
    let pageReads = 0;
    const rooms = Array.from({ length: 20 }, (_, i) => ({
      id: `room-${i + 1}`,
      name: `Chat number ${i + 1}`,
    }));
    next.onFetch(
      answer(ChatRoomsDocument, () => ({
        data: { chatRooms: buildConnection(rooms.map((_, i) => chatNumber(i + 1))) },
      })),
    );
    next.onFetch(
      answer(ViewerIdDocument, () => {
        pageReads += 1;
        return { data: { me: { id: CHAT_CURRENT_USER.id } } };
      }),
    );
    answerConversations(next, rooms.map(greetingIn));

    await authenticatedPage.goto("/en/chat");
    const first = roomInList(authenticatedPage, "Chat number 19");
    const second = roomInList(authenticatedPage, "Chat number 20");
    await waitUntilLive(first);
    const list = authenticatedPage.locator('[data-slot="scroll-area-viewport"]');
    await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    const before = await distanceFromTop(list);
    expect(before).toBeGreaterThan(0);

    await first.press("Enter");
    await expect(messageIn(authenticatedPage, "Chat number 19")).toBeVisible();
    await second.press("Enter");
    await expect(messageIn(authenticatedPage, "Chat number 20")).toBeVisible();

    await expect(authenticatedPage).toHaveURL(/\/en\/chat\?room=room-20$/);
    await expect(second).toBeFocused();
    expect(await distanceFromTop(list)).toBe(before);
    expect(pageReads).toBe(1);
  });

  test("Back and Forward return to the chat that was open", async ({ authenticatedPage, next }) => {
    const rooms = [
      { id: "room-1", name: "Chat number 1" },
      { id: "room-2", name: "Chat number 2" },
    ];
    const leftTheChat = Promise.withResolvers<void>();
    let hasPicked = false;
    next.onFetch(
      answer(ChatRoomsDocument, () => ({
        data: { chatRooms: buildConnection([chatNumber(1), chatNumber(2)]) },
      })),
    );
    next.onFetch(
      answer(ViewerIdDocument, async () => {
        if (hasPicked) await leftTheChat.promise;
        return { data: { me: { id: CHAT_CURRENT_USER.id } } };
      }),
    );
    answerConversations(next, rooms.map(greetingIn));
    answerFeed(next, []);

    await authenticatedPage.goto("/en/chat?room=room-1");
    await expect(messageIn(authenticatedPage, "Chat number 1")).toBeVisible();
    hasPicked = true;
    await roomInList(authenticatedPage, "Chat number 2").click();
    await expect(messageIn(authenticatedPage, "Chat number 2")).toBeVisible();
    await goToTheFeed(authenticatedPage);
    leftTheChat.resolve();

    await authenticatedPage.goBack();
    await expect(messageIn(authenticatedPage, "Chat number 2")).toBeVisible();
    await expect(authenticatedPage).toHaveURL(/\/en\/chat\?room=room-2$/);

    await authenticatedPage.goForward();
    await expect(
      authenticatedPage.getByRole("heading", { name: "Activity Feed" }),
    ).toBeVisible();
    await authenticatedPage.goBack();
    await expect(messageIn(authenticatedPage, "Chat number 2")).toBeVisible();
  });

  test("Back returns to a chat opened by its address, with the chats that came since", async ({
    authenticatedPage,
    next,
  }) => {
    const rooms = [chatNumber(1)];
    answerViewer(next);
    next.onFetch(
      answer(ChatRoomsDocument, () => ({ data: { chatRooms: buildConnection(rooms) } })),
    );
    answerConversations(next, [greetingIn({ id: "room-elsewhere", name: "Not in the list" })]);
    answerFeed(next, []);

    await authenticatedPage.goto("/en/chat?room=room-elsewhere");
    await expect(messageIn(authenticatedPage, "Not in the list")).toBeVisible();
    await expect(roomInList(authenticatedPage, "Chat number 1")).toBeVisible();
    await goToTheFeed(authenticatedPage);
    rooms.push(chatNumber(2));

    await authenticatedPage.goBack();

    await expect(messageIn(authenticatedPage, "Not in the list")).toBeVisible();
    await expect(roomInList(authenticatedPage, "Chat number 2")).toBeVisible();
    await expect(authenticatedPage).toHaveURL(/\/en\/chat\?room=room-elsewhere$/);
  });

  test("on a phone opening a chat reads it, Back closes it and shows the list, and it opens again", async ({
    authenticatedPage,
    next,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    answerChatPage(next, { rooms: [chatNumber(1)] });
    const conversation = greetingIn({ id: "room-1", name: "Chat number 1" });
    answerConversations(next, [conversation]);
    const row = roomInList(authenticatedPage, "Chat number 1");
    const message = messageIn(authenticatedPage, "Chat number 1");

    await authenticatedPage.goto("/en/chat");
    await waitUntilLive(row);
    const marks = marking(authenticatedPage, conversation.messages[0]);
    await row.click();
    await expect(message).toBeVisible();
    await expect(row).toBeHidden();
    await marks;

    await authenticatedPage.getByRole("button", { name: "Back", exact: true }).click();
    await expect(row).toBeVisible();
    await expect(message).toBeHidden();

    await row.click();
    await expect(message).toBeVisible();
  });

  test("on a phone the browser's Back closes the opened chat and shows the list, and then leaves the chats", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    answerFeed(next, []);
    answerChatPage(next, { rooms: [chatNumber(1)] });
    answerConversations(next, [greetingIn({ id: "room-1", name: "Chat number 1" })]);
    const row = roomInList(page, "Chat number 1");
    const message = messageIn(page, "Chat number 1");
    await page.goto("/en");
    await page.getByRole("link", { name: "Messages", exact: true }).click();
    await waitUntilLive(row);
    await row.press("Enter");
    await expect(message).toBeVisible();

    await page.goBack();
    await expect(row).toBeVisible();
    await expect(message).toBeHidden();
    await expect(page).toHaveURL(/\/en\/chat$/);
    await expect(page.locator("#chat-room-1")).toBeFocused();

    await page.goForward();
    await expect(message).toBeVisible();
    await expect(page).toHaveURL(/\/en\/chat\?room=room-1$/);

    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(row).toBeVisible();
    await expect(page).toHaveURL(/\/en\/chat$/);

    await page.goBack();
    await expect(page.getByRole("heading", { name: "Activity Feed" })).toBeVisible();
  });

  test("on a phone the browser's Back leaves the chats after a chat that was read again was reopened with Forward", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    answerFeed(next, []);
    answerChatPage(next, { rooms: [chatNumber(1)] });
    answerConversations(next, [
      {
        room: mockChatRoomDetail({ id: "room-1" }),
        messages: [mockTextMessage({ id: "own", content: "Own", user: CHAT_CURRENT_USER })],
      },
    ]);
    next.onFetch(
      answer(DeleteChatMessageDocument, () => ({
        data: { deleteChatMessage: { __typename: "RefusedError" as const, reference: "refused" } },
      })),
    );
    const row = roomInList(page, "Chat number 1");
    const message = page.locator("#message-own");
    await page.goto("/en");
    await page.getByRole("link", { name: "Messages", exact: true }).click();
    await waitUntilLive(row);
    await row.click();
    await message.getByRole("button", { name: "More options" }).press("Enter");
    await page.getByRole("menuitem", { name: "Delete" }).press("Enter");
    const question = page.getByRole("alertdialog");
    await question.getByRole("button", { name: "Delete" }).press("Enter");
    // React closes the question in the same step in which Next shows the page it has read again.
    await expect(question).toHaveCount(0);

    await page.goBack();
    await expect(row).toBeVisible();
    await page.goForward();
    await expect(message).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(row).toBeVisible();
    await expect(page).toHaveURL(/\/en\/chat$/);
    await page.goBack();

    await expect(page.getByRole("heading", { name: "Activity Feed" })).toBeVisible();
  });

  test("the Messages tab closes the open chat on a phone, as Back does, and leaves it open beside the list", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    answerFeed(next, []);
    answerChatPage(next, { rooms: [chatNumber(1)] });
    answerConversations(next, [greetingIn({ id: "room-1", name: "Chat number 1" })]);
    const row = roomInList(page, "Chat number 1");
    const message = messageIn(page, "Chat number 1");
    const messagesTab = page.getByRole("link", { name: "Messages", exact: true });
    await page.goto("/en");
    await messagesTab.click();
    await waitUntilLive(row);
    await row.click();
    await expect(message).toBeVisible();

    await messagesTab.click();
    await expect(row).toBeVisible();
    await expect(message).toBeHidden();
    await expect(page).toHaveURL(/\/en\/chat$/);

    await page.goForward();
    await expect(message).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 700 });
    await expect(row).toBeVisible();
    await messagesTab.press("Enter");
    await expectToKeepFocus(messagesTab);
    await expect(message).toBeVisible();
    await expect(page).toHaveURL(/\/en\/chat\?room=room-1$/);

    await page.setViewportSize({ width: 375, height: 667 });
    await messagesTab.click();
    await expect(page).toHaveURL(/\/en\/chat$/);
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Activity Feed" })).toBeVisible();
  });

  test("on a phone a photo that was not sent shows its picture again after Back", async ({
    authenticatedPage,
    next,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    answerChatPage(next, { rooms: [chatNumber(1)] });
    answerConversations(next, [greetingIn({ id: "room-1", name: "Chat number 1" })]);
    const row = roomInList(authenticatedPage, "Chat number 1");
    const caption = authenticatedPage.getByPlaceholder("Add a caption…");
    const picture = authenticatedPage.locator("[data-slot=message-input] img");

    await authenticatedPage.goto("/en/chat");
    await waitUntilLive(row);
    await row.click();
    await expect(messageIn(authenticatedPage, "Chat number 1")).toBeVisible();
    await authenticatedPage.locator('input[type="file"]').setInputFiles(pngFile("photo.png"));
    await caption.fill("Our new court");

    await authenticatedPage.getByRole("button", { name: "Back", exact: true }).click();
    await expect(caption).toBeHidden();
    await row.click();

    await expect(caption).toHaveValue("Our new court");
    await expect(picture).toHaveJSProperty("complete", true);
    await expect(picture).toHaveJSProperty("naturalWidth", 1);
  });

  test("on a phone the focus goes with the chat that opens and the list that comes back", async ({
    authenticatedPage,
    next,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    answerChatPage(next, { rooms: [chatNumber(1), chatNumber(2)] });
    answerConversations(next, [greetingIn({ id: "room-2", name: "Chat number 2" })]);
    const row = roomInList(authenticatedPage, "Chat number 2");

    await authenticatedPage.goto("/en/chat");
    await waitUntilLive(row);
    await expect(focusedAround(authenticatedPage, row)).toHaveCount(0);

    await row.press("Enter");
    await expect(messageIn(authenticatedPage, "Chat number 2")).toBeVisible();
    await expect(
      authenticatedPage.getByRole("region", { name: "Conversation", exact: true }),
    ).toBeFocused();

    await authenticatedPage.getByRole("button", { name: "Back", exact: true }).press("Enter");
    await expect(authenticatedPage.locator("#chat-room-2")).toBeFocused();
  });

  test("on a phone the focus goes to the list when the chat that closes is not in it", async ({
    authenticatedPage,
    next,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    answerChatPage(next, { rooms: [chatNumber(1)] });
    answerConversations(next, [greetingIn({ id: "room-elsewhere", name: "Not in the list" })]);

    await authenticatedPage.goto("/en/chat?room=room-elsewhere");
    await expect(messageIn(authenticatedPage, "Not in the list")).toBeVisible();
    await authenticatedPage.getByRole("button", { name: "Back", exact: true }).press("Enter");

    await expect(
      authenticatedPage.getByRole("region", { name: "Conversations", exact: true }),
    ).toBeFocused();
  });

  for (const { where, size } of [
    { where: "on a phone", size: { width: 390, height: 844 } },
    { where: "in a wide window", size: { width: 1280, height: 720 } },
  ]) {
    test(`${where} the focus goes to the list when the viewer leaves the chat`, async ({
      authenticatedPage,
      next,
    }) => {
      await authenticatedPage.setViewportSize(size);
      answerChatPage(next, { rooms: [chatNumber(1), chatNumber(2)] });
      answerConversations(next, [
        {
          room: mockChatRoomDetail({
            __typename: "GroupChatRoom",
            id: "room-2",
            name: "Chat number 2",
            canLeave: true,
          }),
        },
      ]);
      next.onFetch(
        answer(LeaveChatRoomDocument, () => ({
          data: { leaveChatRoom: { __typename: "LeaveChatRoomResponse" as const } },
        })),
      );

      await authenticatedPage.goto("/en/chat?room=room-2");
      const members = authenticatedPage.getByRole("button", { name: "Members" });
      await waitUntilLive(members);
      await members.press("Enter");
      await authenticatedPage.getByRole("button", { name: "Leave Chat" }).press("Enter");
      await authenticatedPage
        .getByRole("alertdialog")
        .getByRole("button", { name: "Leave Chat" })
        .press("Enter");

      await expect(roomInList(authenticatedPage, "Chat number 2")).toHaveCount(0);
      await expect(
        focusedAround(authenticatedPage, roomInList(authenticatedPage, "Chat number 1")),
      ).toHaveCount(1);
    });
  }

  test("a chat that couldn't load opens after Try again", async ({ authenticatedPage, next }) => {
    const { room, messages } = greetingIn({ id: "room-1", name: "Chat number 1" });
    let canLoad = false;
    answerChatPage(next, { rooms: [chatNumber(1)] });
    answerMarkingAsRead(next);
    next.onFetch(answer(ChatRoomDocument, () => ({ data: { chatRoom: room } })));
    next.onFetch(
      answer(ChatMessagesDocument, () =>
        canLoad ? messagesPage(messages) : new Response(null, { status: 500 }),
      ),
    );
    const readAtTheStart = authenticatedPage.waitForResponse(/\/api\/read\/chat-rooms\?/);

    await authenticatedPage.goto("/en/chat");
    const row = roomInList(authenticatedPage, "Chat number 1");
    await waitUntilLive(row);
    await readAtTheStart;
    await row.click();
    const retry = authenticatedPage.getByRole("button", { name: "Try again" });
    await expect(retry).toBeVisible();
    await expect(authenticatedPage.getByPlaceholder("Type a message…")).toHaveCount(0);

    canLoad = true;
    await retry.press("Enter");

    const message = messageIn(authenticatedPage, "Chat number 1");
    await expect(message).toBeVisible();
    await expect(focusedAround(authenticatedPage, message)).toHaveCount(1);
  });

  test("a chat that is gone says so, and a phone can go back to the list", async ({
    authenticatedPage,
    next,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    const gone = {
      data: { chatRoom: null },
      errors: [
        {
          message: "No chat",
          locations: [],
          path: ["chatRoom"],
          extensions: { classification: "FORBIDDEN" },
        },
      ],
    };
    answerChatPage(next, { rooms: [chatNumber(1)] });
    next.onFetch(answer(ChatRoomDocument, () => gone));
    next.onFetch(answer(ChatMessagesDocument, () => gone));

    await authenticatedPage.goto("/en/chat?room=room-gone");
    await expect(authenticatedPage.getByText("Conversation not found")).toHaveCount(1);
    await expect(authenticatedPage.getByRole("button", { name: "Try again" })).toHaveCount(0);

    await authenticatedPage.getByRole("button", { name: "Back", exact: true }).click();
    await expect(roomInList(authenticatedPage, "Chat number 1")).toBeVisible();
  });

  test("sending a message does not wait for more chats", async ({ authenticatedPage, next }) => {
    const nextPageAsked = Promise.withResolvers<void>();
    const nextPageGate = Promise.withResolvers<void>();
    answerViewer(next);
    next.onFetch(
      answer(ChatRoomsDocument, async ({ after }) => {
        if (!after) return firstOfTwoPages();
        nextPageAsked.resolve();
        await nextPageGate.promise;
        return lastPage();
      }),
    );
    answerConversations(next, [{ room: mockChatRoomDetail(firstGroup) }]);
    answerSending(next);

    await authenticatedPage.goto(`/en/chat?room=${firstGroup.id}`);
    await nextPageAsked.promise;
    await typeAndSend(authenticatedPage, "Not held back");

    await expect(
      authenticatedPage.getByLabel("Messages").getByText("Not held back"),
    ).toBeVisible();
    const secondGroup = authenticatedPage.getByRole("button", { name: /Second Group/ });
    await expect(secondGroup).toHaveCount(0);
    nextPageGate.resolve();
    await expect(secondGroup).toBeVisible();
  });

  test("authenticated: empty state when no chat rooms", async ({
    authenticatedPage,
    next,
  }) => {
    answerChatPage(next, { rooms: [] });
    await authenticatedPage.goto("/en/chat");
    await expect(authenticatedPage).toHaveURL(/\/en\/chat/);
    await expect(authenticatedPage.getByText("No conversations yet.")).toBeVisible();
  });

  test("day separators render at a day boundary and the send flow still works", async ({
    authenticatedPage,
    next,
  }) => {
    const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
    const nowUtc = new Date();
    const anchorUtc = Date.UTC(
      nowUtc.getUTCFullYear(),
      nowUtc.getUTCMonth(),
      nowUtc.getUTCDate(),
      2,
      0,
      0,
    );
    const olderTimestamp = new Date(anchorUtc - THREE_DAYS_MS).toISOString();
    const todayTimestamp = new Date().toISOString();

    const olderMessage = mockTextMessage({
      id: "msg-older-day",
      createdDate: olderTimestamp,
      content: "Hey from a few days ago",
      user: CHAT_OTHER_USER,
    });
    const todayMessage = mockTextMessage({
      id: "msg-today",
      createdDate: todayTimestamp,
      content: "Hi from today",
      user: CHAT_OTHER_USER,
    });

    const roomListEntry = mockChatRoomListNode({
      id: "room-day-boundary",
      lastMessage: todayMessage,
    });

    answerChatPage(next, { rooms: [roomListEntry] });
    answerConversations(next, [
      {
        room: mockChatRoomDetail({ id: "room-day-boundary" }),
        messages: [olderMessage, todayMessage],
      },
    ]);
    answerSending(next);

    await authenticatedPage.goto("/en/chat?room=room-day-boundary");

    const thread = authenticatedPage.getByLabel("Messages");
    await expect(thread.getByText("Hey from a few days ago")).toBeVisible();
    await expect(thread.getByText("Hi from today")).toBeVisible();

    const daySeparators = thread.locator(
      '[data-slot="marker"][data-variant="separator"]',
    );
    await expect(daySeparators).toHaveCount(2);

    const expectedOlderLabel = new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      timeZone: "America/New_York",
    }).format(new Date(olderTimestamp));
    await expect(daySeparators.nth(0)).toContainText(expectedOlderLabel);
    await expect(daySeparators.nth(1)).toHaveText("Today");

    await expect(daySeparators.nth(0)).toHaveAttribute("aria-hidden", "true");
    // Element-level (not role-based) query: aria-hidden empties the a11y
    // tree, so getByRole would count 0 regardless — check real DOM instead.
    await expect(daySeparators.nth(0).locator("button, a")).toHaveCount(0);

    await authenticatedPage
      .getByPlaceholder("Type a message…")
      .fill("Sending after the separators");
    await authenticatedPage.getByRole("button", { name: "Send" }).click();
    await expect(
      thread.getByText("Sending after the separators"),
    ).toBeVisible();
  });

  test("a captioned media message can be sent and renders with its caption", async ({
    authenticatedPage,
    next,
  }) => {
    const room = mockChatRoomDetail({ id: "room-media-caption" });
    const roomListEntry = mockChatRoomListNode({ id: "room-media-caption" });

    answerChatPage(next, { rooms: [roomListEntry] });
    answerConversations(next, [{ room }]);
    acceptUpload(next);
    answerSending(next);

    let putCalled = false;
    let putMethod: string | undefined;
    let putContentType: string | undefined;
    let putIfNoneMatch: string | undefined;
    await authenticatedPage.route("**/test-s3-put/*", (route) => {
      putCalled = true;
      putMethod = route.request().method();
      putContentType = route.request().headers()["content-type"];
      putIfNoneMatch = route.request().headers()["if-none-match"];
      return route.fulfill({ status: 200 });
    });

    await authenticatedPage.goto("/en/chat?room=room-media-caption");

    await expect(authenticatedPage.getByPlaceholder("Type a message…")).toBeVisible();

    await authenticatedPage.locator('input[type="file"]').setInputFiles(pngFile("photo.png"));

    await authenticatedPage
      .getByPlaceholder("Add a caption…")
      .fill("A lovely caption");
    await authenticatedPage.getByRole("button", { name: "Send" }).click();

    await expect(authenticatedPage.getByAltText("photo.png")).toBeVisible();
    await expect(authenticatedPage.getByText("A lovely caption")).toBeVisible();
    expect(putCalled).toBe(true);
    expect(putMethod).toBe("PUT");
    expect(putContentType).toBe("image/webp");
    expect(putIfNoneMatch).toBe("*");
  });

  test("a confirm-time content rejection toasts, keeping the caption and attachment", async ({
    authenticatedPage,
    next,
  }) => {
    const room = mockChatRoomDetail({ id: "room-media-rejected" });
    const roomListEntry = mockChatRoomListNode({ id: "room-media-rejected" });

    answerChatPage(next, { rooms: [roomListEntry] });
    answerConversations(next, [{ room }]);
    next.onFetch(
      answer(SendChatMessageDocument, () => ({
        data: { sendChatMessage: { __typename: "InputError" as const, reference: "ref-1" } },
      })),
    );
    acceptUpload(next);
    await authenticatedPage.route("**/test-s3-put/*", (route) =>
      route.fulfill({ status: 200 }),
    );

    await authenticatedPage.goto("/en/chat?room=room-media-rejected");
    await expect(authenticatedPage.getByPlaceholder("Type a message…")).toBeVisible();

    await authenticatedPage.locator('input[type="file"]').setInputFiles(pngFile("photo.png"));
    const caption = authenticatedPage.getByPlaceholder("Add a caption…");
    await caption.fill("Keep this caption");
    await authenticatedPage.getByRole("button", { name: "Send" }).click();

    await expect(
      authenticatedPage.getByText("This file can't be used. Choose another one."),
    ).toBeVisible();
    await expect(caption).toHaveValue("Keep this caption");
    await expect(authenticatedPage.getByText("photo.png")).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: "Remove attachment" }),
    ).toBeVisible();
  });

  test("pressing Home to the top keeps the place when older history loads", async ({
    authenticatedPage,
    next,
  }) => {
    const olderPageGate = serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await viewport.focus();
    await authenticatedPage.keyboard.press("Home");
    await expect
      .poll(() => distanceFromTop(viewport))
      .toBeLessThanOrEqual(100);

    await expectPlaceKeptWhenOlderHistoryLoads(
      authenticatedPage,
      viewport,
      olderPageGate,
    );
  });

  test("dragging the scrollbar to the top after the room opens keeps the place when older history loads", async ({
    authenticatedPage,
    next,
  }) => {
    const olderPageGate = serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await expect(viewport).not.toHaveAttribute("data-autoscrolling");
    await viewport.evaluate((el) => {
      el.scrollTop = 0;
    });

    await expectPlaceKeptWhenOlderHistoryLoads(
      authenticatedPage,
      viewport,
      olderPageGate,
    );
  });

  test("older messages that couldn't load come after Try again, and the place is kept", async ({
    authenticatedPage,
    next,
  }) => {
    const olderPageGate = serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);
    const retry = authenticatedPage.getByRole("button", { name: "Try again" });
    await authenticatedPage.route(
      /\/api\/read\/chat-messages\?.*before/,
      (route) => route.fulfill({ status: 500 }),
      { times: 2 },
    );
    const threadHeight = () => viewport.evaluate((el) => el.scrollHeight);
    const heightBefore = await threadHeight();

    await viewport.focus();
    await authenticatedPage.keyboard.press("Home");
    await expect(retry).toBeVisible();
    await expect(viewport).toBeFocused();
    expect(await threadHeight()).toBe(heightBefore);

    await retry.hover();
    await authenticatedPage.mouse.wheel(0, 400);
    await expect(viewport).toHaveAttribute("data-scrollable", /start/);
    await expect(retry).toHaveCount(0);

    await viewport.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(retry).toBeEnabled();
    await authenticatedPage.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    await viewport.getByText("Message number 0", { exact: true }).click({ trial: true });

    await retry.click();
    await expect(retry).toHaveAttribute("aria-busy", "true");
    await expect(retry).toBeFocused();

    await expectPlaceKeptWhenOlderHistoryLoads(
      authenticatedPage,
      viewport,
      olderPageGate,
    );
    await expect(retry).toHaveCount(0);
    await expect(
      authenticatedPage.getByRole("region", { name: "Conversation", exact: true }),
    ).toBeFocused();
  });

  test("pressing Home near the newest message stops following new messages", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);
    await expectReaderAtTheEnd(viewport);
    const distanceAtTheEnd = await distanceFromEnd(viewport);

    const firstSmoothScrollStep = 30;
    const newestMessageGrowth = 120;

    await viewport.evaluate((el, step) => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
      el.scrollTop -= step;
      el.dispatchEvent(new Event("scroll"));
    }, firstSmoothScrollStep);
    await waitForAnimationFrames(viewport, 2);
    await padNewestMessage(viewport, newestMessageGrowth);

    expect(await distanceFromEnd(viewport)).toBe(
      distanceAtTheEnd + firstSmoothScrollStep + newestMessageGrowth,
    );
  });

  test("turning the wheel toward the newest message keeps following new messages", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await viewport.evaluate((el) => {
      el.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true }));
    });
    await padNewestMessage(viewport, 120);

    await expectReaderAtTheEnd(viewport);
  });

  test("turning the wheel sideways keeps following new messages", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await viewport.evaluate((el) => {
      el.dispatchEvent(new WheelEvent("wheel", { deltaX: 100, bubbles: true }));
    });
    await padNewestMessage(viewport, 120);

    await expectReaderAtTheEnd(viewport);
  });

  for (const { name, key } of [
    { name: "End", key: "End" },
    { name: "ArrowDown", key: "ArrowDown" },
    { name: "PageDown", key: "PageDown" },
    { name: "Space", key: " " },
  ]) {
    test(`pressing ${name} at the newest message keeps following new messages`, async ({
      authenticatedPage,
      next,
    }) => {
      serveRoomWithOlderHistory(next);
      const viewport = await openRoomWithOlderHistory(authenticatedPage);

      await viewport.evaluate((el, pressed) => {
        el.dispatchEvent(new KeyboardEvent("keydown", { key: pressed, bubbles: true }));
      }, key);
      await padNewestMessage(viewport, 120);

      await expectReaderAtTheEnd(viewport);
    });
  }

  test("pressing Home right after the list follows a new message stops following", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);
    await expectReaderAtTheEnd(viewport);
    const distanceAtTheEnd = await distanceFromEnd(viewport);

    const firstSmoothScrollStep = 30;

    await pressHomeRightAfterTheNextAutomaticScroll(
      viewport,
      firstSmoothScrollStep,
    );
    await padNewestMessage(viewport, 120);
    await padNewestMessage(viewport, 200);

    expect(await distanceFromEnd(viewport)).toBe(
      distanceAtTheEnd + firstSmoothScrollStep + 200 - 120,
    );
  });

  test("pressing Home during an automatic scroll shows the scrollbar at once", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await pressHomeRightAfterTheNextAutomaticScroll(viewport, 30);
    await padNewestMessage(viewport, 120);

    await expect(viewport).toHaveAttribute(
      "data-autoscrolling-before-home",
      "true",
    );
    await expect(viewport).toHaveAttribute(
      "data-autoscrolling-after-home",
      "false",
    );
  });

  test("scrolling back down to the newest message resumes following", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await scrollUpWithTheWheel(viewport, 50);
    await viewport.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      el.dispatchEvent(new Event("scroll"));
    });
    await waitForAnimationFrames(viewport, 2);
    await padNewestMessage(viewport, 120);

    await expectReaderAtTheEnd(viewport);
  });

  test("following resumes when the newest message shrinks back to a reader who scrolled away", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await padNewestMessage(viewport, 400);
    await scrollUpWithTheWheel(viewport, 300);
    await padNewestMessage(viewport, 0);
    await padNewestMessage(viewport, 120);

    await expectReaderAtTheEnd(viewport);
  });

  test("loading older history close to the newest message does not start following", async ({
    authenticatedPage,
    next,
  }) => {
    const olderPageGate = serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    const hiddenHeight = 180;
    const wheelStep = 90;
    for (let attempt = 0; attempt < 2; attempt++) {
      const size = authenticatedPage.viewportSize()!;
      const excess = await viewport.evaluate(
        (el) => el.scrollHeight - el.clientHeight,
      );
      await authenticatedPage.setViewportSize({
        width: size.width,
        height: size.height + excess - hiddenHeight,
      });
      await waitForAnimationFrames(viewport, 3);
    }
    expect(await distanceFromTop(viewport)).toBe(hiddenHeight);

    await scrollUpWithTheWheel(viewport, wheelStep);
    olderPageGate.resolve();
    await expect(viewport.getByText("Older message number 9")).toBeAttached();
    await waitForAnimationFrames(viewport, 3);
    const distanceAfterOlderHistory = await distanceFromEnd(viewport);

    await padNewestMessage(viewport, 120);
    expect(await distanceFromEnd(viewport)).toBe(
      distanceAfterOlderHistory + 120,
    );
  });

  test("a swipe toward the newest message after a swipe away resumes following", async ({
    authenticatedPage,
    next,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "Only Chromium lets a desktop page construct TouchEvent",
    );
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await viewport.evaluate((el) => {
      const swipe = (fromY: number, toY: number) => {
        const finger = (clientY: number) => [
          new Touch({ identifier: 1, target: el, clientX: 100, clientY }),
        ];
        el.dispatchEvent(
          new TouchEvent("touchstart", { touches: finger(fromY), bubbles: true }),
        );
        el.dispatchEvent(
          new TouchEvent("touchmove", { touches: finger(toY), bubbles: true }),
        );
        el.dispatchEvent(new TouchEvent("touchend", { touches: [], bubbles: true }));
      };
      swipe(200, 300);
      swipe(600, 500);
    });
    await waitForAnimationFrames(viewport, 2);
    await padNewestMessage(viewport, 120);

    await expectReaderAtTheEnd(viewport);
  });

  for (const { where, scrolledUp } of [
    { where: "after nudging up a little", scrolledUp: 50 },
    { where: "from far up", scrolledUp: 1000 },
  ]) {
    test(`sending a message ${where} brings the reader to it`, async ({
      authenticatedPage,
      next,
    }) => {
      serveRoomWithOlderHistory(next);
      answerSending(next);
      const viewport = await openRoomWithOlderHistory(authenticatedPage);

      await scrollUpWithTheWheel(viewport, scrolledUp);
      await typeAndSend(authenticatedPage, `Sent ${where}`);

      await expect(viewport.getByText(`Sent ${where}`)).toBeVisible();
      await waitForAnimationFrames(viewport, 3);
      await expectReaderAtTheEnd(viewport);
    });
  }

  test("someone else's message does not move a reader who scrolled up", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const chatEvents = await serveChatEvents(authenticatedPage);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await scrollUpWithTheWheel(viewport, 50);
    const readerPosition = await distanceFromTop(viewport);
    await chatEvents.messageSent(
      mockChatRoomListNode({ id: "room-scroll-preserve" }),
      mockTextMessage({
        id: "msg-from-someone-else",
        content: "A message from someone else",
        user: CHAT_OTHER_USER,
      }),
    );

    await expect(viewport.getByText("A message from someone else")).toBeVisible();
    await waitForAnimationFrames(viewport, 3);
    expect(await distanceFromTop(viewport)).toBe(readerPosition);
  });

  test("a send that is slow to answer does not pull back a reader who scrolled up meanwhile", async ({
    authenticatedPage,
    next,
  }) => {
    const sendResponseGate = Promise.withResolvers<void>();
    serveRoomWithOlderHistory(next);
    answerSending(next, sendResponseGate.promise);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await typeAndSend(authenticatedPage, "A slow send");
    await expect(authenticatedPage.getByPlaceholder("Type a message…")).not.toBeEditable();
    await waitForAnimationFrames(viewport, 2);
    await scrollUpWithTheWheel(viewport, 1000);
    const readerPosition = await distanceFromTop(viewport);
    sendResponseGate.resolve();

    await expect(viewport.getByText("A slow send")).toBeAttached();
    await waitForAnimationFrames(viewport, 3);
    expect(await distanceFromTop(viewport)).toBe(readerPosition);
  });

  test("the keyboard stays where a message was sent from, and nothing is sent twice", async ({
    authenticatedPage: page,
    next,
  }) => {
    await openOwnMessageOnAPhone(page, next, "Hello from me");
    const field = page.getByPlaceholder("Type a message…");
    const send = page.getByRole("button", { name: "Send" });

    for (const place of [field, send]) {
      const answered = Promise.withResolvers<Response>();
      let requests = 0;
      next.onFetch(
        answer(SendChatMessageDocument, () => {
          requests += 1;
          return answered.promise;
        }),
      );
      await field.fill("On my way");
      await place.press("Enter");
      await expect(field).not.toBeEditable();
      await expectToKeepFocus(place);
      await page.keyboard.press("Enter");
      answered.resolve(new Response(null, { status: 500 }));
      await expect(field).toBeEditable();
      await expect(place).toBeFocused();
      await expect(field).toHaveValue("On my way");
      expect(requests).toBe(1);
    }
  });

  test("the Send button's spinner is the same size as its send icon", async ({
    authenticatedPage,
    next,
  }) => {
    const sendResponseGate = Promise.withResolvers<void>();
    serveRoomWithOlderHistory(next);
    answerSending(next, sendResponseGate.promise);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);
    const sendButton = authenticatedPage.getByRole("button", { name: "Send" });
    const glyphSize = (glyph: Locator) =>
      glyph.evaluate((el) => {
        const style = getComputedStyle(el);
        return `${style.width} x ${style.height}`;
      });
    const iconSize = await glyphSize(sendButton.locator("svg"));

    await typeAndSend(authenticatedPage, "A slow send");
    const spinner = sendButton.locator("[data-slot=spinner]");
    await expect(spinner).toBeVisible();

    expect(await glyphSize(spinner)).toBe(iconSize);
    expect(iconSize).toBe("16px x 16px");
    sendResponseGate.resolve();
    await expect(viewport.getByText("A slow send")).toBeVisible();
  });

  test("a failed send brings the reader to the newest message without adding one", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    failSending(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await scrollUpWithTheWheel(viewport, 1000);
    await typeAndSend(authenticatedPage, "This send fails");

    await expect(authenticatedPage.getByText("Something went wrong. Try again.")).toBeVisible();
    await expect(viewport.getByText("This send fails")).toHaveCount(0);
    await waitForAnimationFrames(viewport, 3);
    await expectReaderAtTheEnd(viewport);
  });

  test("on a phone the message about a failed send leaves the text field and Send free", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    failSending(next);
    await authenticatedPage.setViewportSize({ width: 375, height: 667 });
    await openRoomWithOlderHistory(authenticatedPage);
    const field = authenticatedPage.getByPlaceholder("Type a message…");
    const send = authenticatedPage.getByRole("button", { name: "Send" });
    await field.fill("Not sent");
    await send.click();

    const toast = authenticatedPage.locator("[data-slot=toast]");
    await expect(toast).toBeInViewport({ ratio: 1 });
    await expect(field).toHaveValue("Not sent");
    await expect(async () => {
      const { y, height } = (await toast.boundingBox())!;
      const tops = [(await field.boundingBox())!.y, (await send.boundingBox())!.y];
      expect(Math.min(...tops)).toBeGreaterThanOrEqual(y + height);
    }).toPass({ timeout: 4000 });
  });

  test("on a phone a message that is too long, new or edited, leaves its reason and the button in view", async ({
    authenticatedPage: page,
    next,
  }) => {
    const tooLong = "word ".repeat(1001);
    const reason = page.getByText("Must be 5,000 characters or less");
    await openOwnMessageOnAPhone(page, next, "Hello from me");

    const field = page.getByPlaceholder("Type a message…");
    await field.fill(tooLong);
    await expect(reason).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });

    await field.fill("");
    const edit = await editOwnMessage(page, "Hello from me");
    await edit.fill(tooLong);
    await expect(edit).toBeInViewport({ ratio: 1 });
    await expect(reason).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });
  });

  test("on a phone one very long word, sent, typed or edited, stays inside the window, in a field as wide as before", async ({
    authenticatedPage: page,
    next,
  }) => {
    const word = "x".repeat(480);
    await openOwnMessageOnAPhone(page, next, word);
    await expect(page.getByText(word)).toBeInViewport({ ratio: 1 });

    const field = page.getByPlaceholder("Type a message…");
    const widthWhenEmpty = (await field.boundingBox())!.width;
    await field.fill(word);
    await expect(field).toBeInViewport({ ratio: 1 });
    expect((await field.boundingBox())!.width).toBe(widthWhenEmpty);
    await expect(page.getByRole("button", { name: "Send" })).toBeInViewport({ ratio: 1 });

    await field.fill("");
    await expect(await editOwnMessage(page, word)).toBeInViewport({ ratio: 1 });
  });

  test("in a very short window a long message leaves the newest one in view, and an edit fits", async ({
    authenticatedPage: page,
    next,
  }) => {
    const long = "word ".repeat(400);
    await openOwnMessageOnAPhone(page, next, "Hello from me");
    const field = page.getByPlaceholder("Type a message…");
    const height = async (box: Locator) => (await box.boundingBox())!.height;
    await field.fill(long);
    expect(await height(field)).toBe(160);

    await page.setViewportSize({ width: 375, height: 330 });
    await expect.soft(page.getByText("Hello from me")).toBeInViewport({ ratio: 1 });
    await expect.soft(field).toBeInViewport({ ratio: 1 });

    await field.fill("");
    const edit = await editOwnMessage(page, "Hello from me");
    await edit.fill(long);
    await expect.soft(edit).toBeInViewport({ ratio: 1 });
    await expect.soft(page.getByRole("button", { name: "Save" })).toBeInViewport({ ratio: 1 });

    await edit.press("Escape");
    await expect(field).toBeInViewport({ ratio: 1 });
  });

  test("in a very short window a chat that is not live says so and still shows the newest message", async ({
    authenticatedPage: page,
    next,
  }) => {
    const chatEvents = await serveChatEvents(page);
    answerChatPage(next);
    answerConversations(next, [
      {
        room: mockChatRoomDetail(),
        messages: [
          mockTextMessage({ id: "first", content: "Who is in on Sunday?" }),
          mockTextMessage({ id: "newest", content: "We need two more" }),
        ],
      },
    ]);
    await page.setViewportSize({ width: 375, height: 330 });
    await openChatUntilRead(page, "room-1");

    (await chatEvents.subscription(ChatEventsDocument)).fail("BAD_REQUEST");

    const notLive = page.getByRole("status").filter({ hasText: "Live updates have stopped" });
    await expect(notLive).toBeInViewport({ ratio: 1 });
    await expect.soft(page.getByRole("button", { name: "Reload" })).toBeInViewport({ ratio: 1 });
    await expect
      .soft(page.getByLabel("Messages").getByText("We need two more"))
      .toBeInViewport({ ratio: 1 });
    await expect.soft(page.getByPlaceholder("Type a message…")).toBeInViewport({ ratio: 1 });
  });

  test("a window that becomes very short leaves the field a person types in, though an edit is open", async ({
    authenticatedPage: page,
    next,
  }) => {
    await openOwnMessageOnAPhone(page, next, "Hello from me");
    await editOwnMessage(page, "Hello from me");
    const field = page.getByPlaceholder("Type a message…");
    await field.focus();
    await page.setViewportSize({ width: 375, height: 330 });

    await expectToKeepFocus(field);
    await expect(field).toBeInViewport({ ratio: 1 });
  });

  test("sending a photo from far up brings the reader to it", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    acceptUpload(next);
    answerSending(next);
    await authenticatedPage.route("**/test-s3-put/*", (route) =>
      route.fulfill({ status: 200 }),
    );
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await scrollUpWithTheWheel(viewport, 1000);
    await authenticatedPage.locator('input[type="file"]').setInputFiles(pngFile("photo.png"));
    await authenticatedPage.getByPlaceholder("Add a caption…").fill("A photo from far up");
    await authenticatedPage.getByRole("button", { name: "Send" }).click();

    await expect(viewport.getByText("A photo from far up")).toBeVisible();
    await waitForAnimationFrames(viewport, 3);
    await expectReaderAtTheEnd(viewport);
  });

  const groupMembers = (
    viewerRole: ChatRoomRole,
    otherRole: ChatRoomRole,
    other: { canRemove?: boolean; canChangeRole?: boolean } = {},
  ): ChatRoom["members"] =>
    buildConnection([
      mockChatRoomMember({ id: "member-1", user: CHAT_CURRENT_USER, role: viewerRole }),
      mockChatRoomMember({ id: "member-2", user: CHAT_OTHER_USER, role: otherRole, ...other }),
    ]);

  test("the Jump to Latest button sits in the middle of the thread", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await scrollUpWithTheWheel(viewport, 1000);

    const button = authenticatedPage.getByRole("button", { name: "Jump to Latest" });
    await expect(button).toHaveAttribute("data-active", "true");
    await expect
      .poll(async () => {
        const thread = (await viewport.boundingBox())!;
        const jump = (await button.boundingBox())!;
        return Math.abs(jump.x + jump.width / 2 - (thread.x + thread.width / 2));
      })
      .toBeLessThanOrEqual(1);
  });

  test("the thread's scrollbar is in the theme's border colour on a clear track", async ({
    authenticatedPage,
    next,
  }) => {
    serveRoomWithOlderHistory(next);
    const viewport = await openRoomWithOlderHistory(authenticatedPage);

    await expect(viewport).not.toHaveAttribute("data-autoscrolling");
    const { scrollbarColor, borderColor } = await viewport.evaluate((el) => {
      const probe = document.createElement("div");
      probe.style.color = "var(--border)";
      el.append(probe);
      const borderColor = getComputedStyle(probe).color;
      probe.remove();
      return { scrollbarColor: getComputedStyle(el).scrollbarColor, borderColor };
    });

    expect(scrollbarColor).toBe(`${borderColor} rgba(0, 0, 0, 0)`);
  });

  test("whoever started a direct chat can delete only their own message", async ({
    authenticatedPage,
    next,
  }) => {
    answerChatPage(next);
    answerConversations(next, [
      {
        room: mockChatRoomDetail({ members: groupMembers("OWNER", "MEMBER") }),
        messages: [
          mockTextMessage({ id: "theirs", content: "Theirs" }),
          mockTextMessage({ id: "own", content: "Own", user: CHAT_CURRENT_USER }),
        ],
      },
    ]);

    await authenticatedPage.goto("/en/chat?room=room-1");
    const optionsOf = (messageId: string) =>
      authenticatedPage
        .locator(`#message-${messageId}`)
        .getByRole("button", { name: "More options" });
    await waitUntilLive(optionsOf("theirs"));

    await optionsOf("theirs").press("Enter");
    await expect(authenticatedPage.getByRole("menuitem")).toHaveText(["Reply"]);
    await authenticatedPage.keyboard.press("Escape");
    await expect(authenticatedPage.getByRole("menu")).toHaveCount(0);

    await optionsOf("own").press("Enter");
    await expect(authenticatedPage.getByRole("menuitem")).toHaveText(["Reply", "Edit", "Delete"]);
  });

  test("the keyboard stays at a message that was just deleted", async ({
    authenticatedPage,
    next,
  }) => {
    answerChatPage(next);
    answerConversations(next, [
      {
        room: mockChatRoomDetail(),
        messages: [mockTextMessage({ id: "own", content: "Own", user: CHAT_CURRENT_USER })],
      },
    ]);
    next.onFetch(
      answer(DeleteChatMessageDocument, () => ({
        data: { deleteChatMessage: { __typename: "DeleteChatMessageResponse" as const } },
      })),
    );
    await authenticatedPage.goto("/en/chat?room=room-1");
    const message = authenticatedPage.locator("#message-own");
    const options = message.getByRole("button", { name: "More options" });
    await waitUntilLive(options);

    await options.press("Enter");
    await authenticatedPage.getByRole("menuitem", { name: "Delete" }).press("Enter");
    const question = authenticatedPage.getByRole("alertdialog");
    await question.getByRole("button", { name: "Delete" }).press("Enter");

    await expect(question).toHaveCount(0);
    await expect(message).toHaveText(/This message was deleted/);
    await expect(message).toBeFocused();
  });

  test("group room with no membership flags hides Leave and Add", async ({
    authenticatedPage,
    next,
  }) => {
    const room = mockChatRoomDetail({
      __typename: "GroupChatRoom",
      id: "room-managed",
      name: "Managed Group",
      members: groupMembers("MEMBER", "OWNER"),
    });
    const roomListEntry = mockChatRoomListNode({
      __typename: "GroupChatRoom",
      id: "room-managed",
      name: "Managed Group",
    });

    answerChatPage(next, { rooms: [roomListEntry] });
    answerConversations(next, [{ room }]);

    await authenticatedPage.goto("/en/chat?room=room-managed");
    await authenticatedPage.getByRole("button", { name: "Members" }).click();

    await expect(
      authenticatedPage.getByRole("heading", { name: "Members" }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: "Leave Chat" }),
    ).toHaveCount(0);
    await expect(
      authenticatedPage.getByRole("button", { name: "Add Member" }),
    ).toHaveCount(0);
  });

  const longNames = [
    "Bartholomeusalexandr Featherstonehaughley",
    "Christabellaseraphin Montgomeryshireworth",
  ];
  for (const { name, size, names } of [
    { name: "long names on a phone", size: { width: 390, height: 844 }, names: longNames },
    { name: "long names in a wide window", size: { width: 1280, height: 720 }, names: longNames },
    {
      name: "a name of 50 letters without a space on a phone",
      size: { width: 390, height: 844 },
      names: ["Abcdefghij".repeat(5)],
    },
  ]) {
    test(`the owner can reach every member's buttons with ${name}`, async ({
      authenticatedPage,
      next,
    }) => {
      const group = { __typename: "GroupChatRoom", id: "room-long-names", name: "Long Names" } as const;
      const room = mockChatRoomDetail({
        ...group,
        canAddMember: true,
        members: buildConnection([
          groupMembers("OWNER", "ADMIN").edges[0].node,
          ...(["ADMIN", "MEMBER"] as const).flatMap((role) =>
            names.map((displayName, i) =>
              mockChatRoomMember({
                id: `${role}-${i}`,
                user: { ...CHAT_OTHER_USER, id: `${role}-${i}`, displayName },
                role,
                canRemove: true,
                canChangeRole: true,
              }),
            ),
          ),
        ]),
      });
      answerChatPage(next, { rooms: [mockChatRoomListNode(group)] });
      answerConversations(next, [{ room }]);

      await authenticatedPage.setViewportSize(size);
      await authenticatedPage.goto("/en/chat?room=room-long-names");
      const openMembers = authenticatedPage.getByRole("button", { name: "Members" });
      await waitUntilLive(openMembers);
      await openMembers.click();

      const panel = authenticatedPage.getByRole("dialog", { name: "Members" });
      const transfer = panel.getByRole("button", { name: "Transfer Ownership" });
      const remove = panel.getByRole("button", { name: "Remove" });
      await expect(transfer).toHaveCount(names.length);
      await expect(remove).toHaveCount(names.length * 2);

      for (const name of names) {
        const shown = panel.getByText(name, { exact: true });
        await expect(shown).toHaveCount(2);
        const lines = await shown.evaluateAll((elements) =>
          elements.map((el) =>
            Math.round(
              el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
            ),
          ),
        );
        expect(Math.max(...lines)).toBeLessThanOrEqual(2);
      }

      const list = panel.locator('[data-slot="scroll-area-viewport"]');
      expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(1);
      expect(
        await panel.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return Array.from(el.querySelectorAll("button"))
            .filter((button) => {
              const { left, right } = button.getBoundingClientRect();
              return left < box.left || right > box.right;
            })
            .map((button) => button.textContent);
        }),
      ).toEqual([]);

      for (const button of [...(await transfer.all()), ...(await remove.all())]) {
        await button.click({ trial: true });
      }
    });
  }

  const groupPastFifty = (
    name: string,
    size: number,
    answers: { canRemove?: boolean; canChangeRole?: boolean },
  ) => {
    const group = { __typename: "GroupChatRoom", id: `room-${name}`, name } as const;
    const others = Array.from({ length: size - 1 }, (_, i) =>
      mockChatRoomMember({
        id: `member-${i + 2}`,
        user: { ...CHAT_OTHER_USER, id: `other-${i + 2}`, displayName: `Player ${i + 2}` },
        ...answers,
      }),
    );
    const [viewer] = groupMembers("OWNER", "MEMBER").edges;
    const room = mockChatRoomDetail({
      ...group,
      members: {
        edges: [viewer, ...others.slice(0, 49).map((node) => ({ node }))],
        pageInfo: { hasNextPage: true, endCursor: "cursor-50" },
      },
    });
    return { group, room, pastFifty: buildConnection(others.slice(49)) };
  };

  test("the member panel goes on past fifty", async ({ authenticatedPage, next }) => {
    const { group, room, pastFifty } = groupPastFifty("league", 53, { canRemove: true });
    const nextPageGate = Promise.withResolvers<void>();
    const askedAfter: unknown[] = [];
    answerChatPage(next, { rooms: [mockChatRoomListNode(group)] });
    answerConversations(next, [{ room }]);
    next.onFetch(
      answer(ChatRoomMembersDocument, async ({ after }) => {
        askedAfter.push(after);
        await nextPageGate.promise;
        return { data: { chatRoom: { members: pastFifty } } };
      }),
    );

    await authenticatedPage.goto("/en/chat?room=room-league");
    const openMembers = authenticatedPage.getByRole("button", { name: "Members" });
    await waitUntilLive(openMembers);
    await openMembers.click();
    const panel = authenticatedPage.getByRole("dialog", { name: "Members" });
    const remove = panel.getByRole("button", { name: "Remove" });
    await expect(remove).toHaveCount(49);
    expect(askedAfter).toEqual([]);

    const removeFiftieth = remove.nth(48);
    await removeFiftieth.evaluate((button) => button.scrollIntoView({ block: "end" }));
    await remove.nth(47).focus();
    await authenticatedPage.keyboard.press("Tab");
    await expect(removeFiftieth).toBeFocused();
    await expect(panel.getByText("Loading…")).toBeVisible();

    nextPageGate.resolve();
    await expect(remove).toHaveCount(52);
    await expect(removeFiftieth).toBeFocused();
    await expect(panel.getByText("Loading…")).toHaveCount(0);
    await authenticatedPage.keyboard.press("Tab");
    await expect(remove.nth(49)).toBeFocused();
    await expect(panel.getByText("Player 51", { exact: true })).toBeInViewport();
    expect(askedAfter).toEqual(["cursor-50"]);
  });

  test("changing roles far down a long member list keeps the reader's place", async ({
    authenticatedPage,
    next,
  }) => {
    const { group, room, pastFifty } = groupPastFifty("long", 96, {
      canRemove: true,
      canChangeRole: true,
    });
    answerChatPage(next, { rooms: [mockChatRoomListNode(group)] });
    answerConversations(next, [{ room }]);
    next.onFetch(
      answer(ChatRoomMembersDocument, () => ({ data: { chatRoom: { members: pastFifty } } })),
    );
    next.onFetch(
      answer(UpdateChatRoomMemberRoleDocument, ({ input: { userId, role } }) => ({
        data: {
          updateChatRoomMemberRole: {
            __typename: "UpdateChatRoomMemberRoleResponse" as const,
            member: { ...pastFifty.edges.find(({ node }) => node.user.id === userId)!.node, role },
          },
        },
      })),
    );

    await openChatUntilRead(authenticatedPage, group.id);
    await authenticatedPage.getByRole("button", { name: "Members" }).click();
    const panel = authenticatedPage.getByRole("dialog", { name: "Members" });
    const rowOf = (place: number) =>
      panel.getByRole("group", { name: `Player ${place}`, exact: true });
    await rowOf(50).scrollIntoViewIfNeeded();
    await rowOf(80).evaluate((row) => row.scrollIntoView({ block: "center" }));
    const list = panel.locator('[data-slot="scroll-area-viewport"]');
    const placeBefore = await distanceFromTop(list);
    const readings: string[] = [];
    authenticatedPage.on("request", (request) => {
      if (request.url().includes("/api/read/")) readings.push(request.url());
    });

    for (const place of [80, 81]) {
      await rowOf(place).getByRole("button", { name: "Promote to Admin" }).press("Enter");
      await expect(rowOf(place).getByText("Admin", { exact: true })).toBeVisible();
      await expect(rowOf(place).getByRole("button", { name: "Demote to Member" })).toBeFocused();
    }

    await expect(rowOf(80)).toBeInViewport();
    expect(Math.abs((await distanceFromTop(list)) - placeBefore)).toBeLessThan(
      WHOLE_PIXEL_ROUNDING_OF_SCROLL_METRICS,
    );
    expect(readings).toEqual([]);
  });

  test("starting a chat with somebody past the first fifty", async ({ authenticatedPage, next }) => {
    const past = mutualFollows[51];
    const created = mockChatRoomListNode({
      id: "room-created",
      members: {
        edges: [
          { node: { user: CHAT_CURRENT_USER } },
          { node: { user: { id: past.id, displayName: past.displayName } } },
        ],
      },
    });
    const createdWith: string[] = [];
    answerChatPage(next, { rooms: [] });
    answerConversations(next, [
      {
        room: mockChatRoomDetail({ id: created.id }),
        messages: [mockTextMessage({ content: "The new chat" })],
      },
    ]);
    next.onFetch(
      answer(MutualFollowsDocument, () => ({ data: { mutualFollows: firstFiftyMutualFollows } })),
    );
    next.onFetch(
      answer(SearchUsersDocument, () => ({
        data: {
          searchUsers: mockFoundUsers([
            mockFoundUser({ ...past, canSendMessage: true }),
          ]),
        },
      })),
    );
    next.onFetch(
      answer(CreateDirectMessageDocument, ({ input }) => {
        createdWith.push(input.userId);
        return {
          data: {
            createDirectMessage: {
              __typename: "CreateDirectMessageResponse" as const,
              chatRoom: created,
            },
          },
        };
      }),
    );

    await authenticatedPage.goto("/en/chat");
    const newChat = authenticatedPage.getByRole("button", { name: "New Chat" });
    await waitUntilLive(newChat);
    await newChat.click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "New Chat" });
    await expect(dialog.getByRole("checkbox")).toHaveCount(50);

    const searchBox = dialog.getByRole("textbox", { name: "Search people…" });
    await searchBox.fill("Player 52");
    await dialog.getByRole("checkbox", { name: "Player 52" }).click();
    await searchBox.fill("");
    await expect(dialog.getByRole("checkbox")).toHaveCount(50);
    await expect(dialog.getByRole("button", { name: "Remove Player 52" })).toBeVisible();
    await dialog.getByRole("button", { name: "Create" }).click();

    await expect(authenticatedPage.getByLabel("Messages").getByText("The new chat")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(createdWith).toEqual([past.id]);
  });

  test("the keyboard alone goes on past the first fifty people to choose", async ({
    authenticatedPage,
    next,
  }) => {
    const nextPageGate = Promise.withResolvers<void>();
    const askedAfter: unknown[] = [];
    answerChatPage(next, { rooms: [] });
    next.onFetch(
      answer(MutualFollowsDocument, async ({ after }) => {
        if (!after) return { data: { mutualFollows: firstFiftyMutualFollows } };
        askedAfter.push(after);
        await nextPageGate.promise;
        return { data: { mutualFollows: buildConnection(mutualFollows.slice(50)) } };
      }),
    );

    await authenticatedPage.goto("/en/chat");
    const newChat = authenticatedPage.getByRole("button", { name: "New Chat" });
    await waitUntilLive(newChat);
    await newChat.click();
    const dialog = authenticatedPage.getByRole("dialog", { name: "New Chat" });
    const people = dialog.getByRole("checkbox");
    await expect(people).toHaveCount(50);
    expect(askedAfter).toEqual([]);

    const fiftieth = people.nth(49);
    await fiftieth.evaluate((checkbox) => checkbox.scrollIntoView({ block: "end" }));
    await people.nth(48).focus();
    await authenticatedPage.keyboard.press("Tab");
    await expect(fiftieth).toBeFocused();
    await expect(dialog.getByText("Loading…")).toBeVisible();

    nextPageGate.resolve();
    await expect(people).toHaveCount(52);
    await authenticatedPage.keyboard.press("Tab");
    await expect(people.nth(50)).toBeFocused();
    await expect(people.nth(50)).toBeInViewport();
    expect(askedAfter).toEqual(["cursor-50"]);
  });

  test("after a lost connection: dots, order and the missed message", async ({
    authenticatedPage,
    next,
  }) => {
    const chatEvents = await serveChatEvents(authenticatedPage);
    const rooms = [chatNumber(1), chatNumber(2), chatNumber(3)];
    const conversation = greetingIn({ id: "room-1", name: "Chat number 1" });
    const missed = mockTextMessage({ id: "msg-missed", content: "Sent while you were away" });
    answerViewer(next);
    next.onFetch(
      answer(ChatRoomsDocument, () => ({ data: { chatRooms: buildConnection(rooms) } })),
    );
    answerConversations(next, [conversation]);
    const names = authenticatedPage.getByRole("heading", { level: 3, name: /^Chat number/ });

    await openChatUntilRead(authenticatedPage, "room-1");
    await expect(messageIn(authenticatedPage, "Chat number 1")).toBeVisible();
    await expect(names).toHaveText(["Chat number 1", "Chat number 2", "Chat number 3"]);

    const lastMessageDate = new Date().toISOString();
    rooms[2] = { ...rooms[2], isRead: false, lastMessageDate };
    conversation.messages.push(missed);
    const marks = marking(authenticatedPage, missed);
    await chatEvents.loseConnection();

    await expect(names).toHaveText(["Chat number 3", "Chat number 1", "Chat number 2"]);
    await expect(
      roomInList(authenticatedPage, "Chat number 3").getByText("New messages"),
    ).toBeAttached();
    await expect(authenticatedPage.getByText("New messages")).toHaveCount(1);
    await expect(
      authenticatedPage.getByLabel("Messages").getByText("Sent while you were away"),
    ).toBeVisible();
    await marks;
  });

  test("being removed from the open room takes it off the list and closes it", async ({
    authenticatedPage,
    next,
  }) => {
    const group = { __typename: "GroupChatRoom", id: "room-removed", name: "Sunday Group" } as const;
    answerChatPage(next, { rooms: [mockChatRoomListNode(group)] });
    answerConversations(next, [
      { room: mockChatRoomDetail({ ...group, members: groupMembers("MEMBER", "OWNER") }) },
    ]);
    const pageErrors: Error[] = [];
    authenticatedPage.on("pageerror", (error) => pageErrors.push(error));
    const chatEvents = await serveChatEvents(authenticatedPage);

    await authenticatedPage.goto("/en/chat?room=room-removed");
    await expect(authenticatedPage.getByPlaceholder("Type a message…")).toBeVisible();
    await expect(
      authenticatedPage.getByRole("heading", { level: 3, name: "Sunday Group" }),
    ).toBeVisible();

    await chatEvents.memberRemoved("room-removed", CHAT_CURRENT_USER.id);

    await expect(
      authenticatedPage.getByText("Select a conversation or start a new one"),
    ).toBeVisible();
    await expect(authenticatedPage.getByText("Sunday Group")).toHaveCount(0);
    await expect(authenticatedPage).toHaveURL(/\/en\/chat$/);
    expect(pageErrors).toEqual([]);
  });

  test("on a phone a chat opened by its address gives way to the list when the viewer is removed", async ({
    authenticatedPage,
    next,
  }) => {
    await authenticatedPage.setViewportSize({ width: 390, height: 844 });
    answerChatPage(next, { rooms: [chatNumber(1), chatNumber(2)] });
    answerConversations(next, [greetingIn({ id: "room-1", name: "Chat number 1" })]);
    const chatEvents = await serveChatEvents(authenticatedPage);

    await authenticatedPage.goto("/en/chat?room=room-1");
    await expect(messageIn(authenticatedPage, "Chat number 1")).toBeVisible();
    await expect(roomInList(authenticatedPage, "Chat number 2")).toBeHidden();

    await chatEvents.memberRemoved("room-1", CHAT_CURRENT_USER.id);

    await expect(roomInList(authenticatedPage, "Chat number 2")).toBeVisible();
    await expect(roomInList(authenticatedPage, "Chat number 1")).toHaveCount(0);
  });

  test("DM with sendMessage false shows the disabled banner", async ({
    authenticatedPage,
    next,
  }) => {
    const room = mockChatRoomDetail({
      id: "room-dm-disabled",
      canSendMessage: false,
    });
    const roomListEntry = mockChatRoomListNode({ id: "room-dm-disabled" });

    answerChatPage(next, { rooms: [roomListEntry] });
    answerConversations(next, [{ room }]);

    await authenticatedPage.goto("/en/chat?room=room-dm-disabled");

    await expect(
      authenticatedPage.getByRole("status").filter({
        hasText: "You can no longer send messages to this person",
      }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByPlaceholder("Type a message…"),
    ).toHaveCount(0);
  });

  test("group room with sendMessage false shows the disabled message", async ({
    authenticatedPage,
    next,
  }) => {
    const room = mockChatRoomDetail({
      __typename: "GroupChatRoom",
      id: "room-group-disabled",
      name: "Muted Group",
      canSendMessage: false,
      canLeave: true,
    });
    const roomListEntry = mockChatRoomListNode({
      __typename: "GroupChatRoom",
      id: "room-group-disabled",
      name: "Muted Group",
    });

    answerChatPage(next, { rooms: [roomListEntry] });
    answerConversations(next, [{ room }]);

    await authenticatedPage.goto("/en/chat?room=room-group-disabled");

    await expect(
      authenticatedPage.getByRole("status").filter({
        hasText: "You can't send messages in this conversation.",
      }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByPlaceholder("Type a message…"),
    ).toHaveCount(0);
  });

  test("the picked room opens while the previous room is still loading", async ({
    authenticatedPage,
    next,
  }) => {
    const slowRoomEntry = mockChatRoomListNode({
      __typename: "GroupChatRoom",
      id: "room-slow",
      name: "Slow Group",
    });
    const fastRoomEntry = mockChatRoomListNode({
      __typename: "GroupChatRoom",
      id: "room-fast",
      name: "Fast Group",
    });
    const fastFriend = { ...CHAT_OTHER_USER, id: "4242", displayName: "Fast Friend" };
    const slowRoom = mockChatRoomDetail({
      __typename: "GroupChatRoom",
      id: "room-slow",
      name: "Slow Group",
      members: groupMembers("OWNER", "MEMBER"),
    });
    const fastRoom = mockChatRoomDetail({
      __typename: "GroupChatRoom",
      id: "room-fast",
      name: "Fast Group",
      members: buildConnection([
        groupMembers("MEMBER", "MEMBER").edges[0].node,
        mockChatRoomMember({ id: "member-3", user: fastFriend, role: "OWNER" }),
      ]),
    });
    const slowRoomAsked = Promise.withResolvers<void>();
    const slowRoomGate = Promise.withResolvers<void>();
    const slowRoomAnswered = Promise.withResolvers<void>();

    answerChatPage(next, { rooms: [slowRoomEntry, fastRoomEntry] });
    next.onFetch(
      answer(ChatRoomDocument, async ({ id }) => {
        if (id !== slowRoom.id) return { data: { chatRoom: fastRoom } };
        slowRoomAsked.resolve();
        await slowRoomGate.promise;
        slowRoomAnswered.resolve();
        return { data: { chatRoom: slowRoom } };
      }),
    );
    next.onFetch(answer(ChatMessagesDocument, () => messagesPage([])));

    await authenticatedPage.goto("/en/chat?room=room-slow");
    await slowRoomAsked.promise;
    await authenticatedPage.getByRole("button", { name: /Fast Group/ }).click();
    await expect(
      authenticatedPage.getByRole("heading", { level: 2, name: "Fast Group" }),
    ).toBeVisible();

    slowRoomGate.resolve();
    await slowRoomAnswered.promise;
    await waitForAnimationFrames(authenticatedPage.locator("body"), 3);

    await authenticatedPage.getByRole("button", { name: "Members" }).click();
    const panel = authenticatedPage.getByRole("dialog", { name: "Members" });
    await expect(panel.getByText("Fast Friend")).toBeVisible();
    await expect(panel.getByText(CHAT_OTHER_USER.displayName)).toHaveCount(0);
  });

  test("owner sees Leave after transferring ownership", async ({
    authenticatedPage,
    next,
  }) => {
    let transferred = false;
    const roomListEntry = mockChatRoomListNode({
      __typename: "GroupChatRoom",
      id: "room-transfer",
      name: "Transfer Group",
    });
    const groupRoom = () =>
      mockChatRoomDetail({
        __typename: "GroupChatRoom",
        id: "room-transfer",
        name: "Transfer Group",
        canLeave: transferred,
        members: transferred
          ? groupMembers("MEMBER", "OWNER")
          : groupMembers("OWNER", "ADMIN", { canChangeRole: true }),
      });

    answerChatPage(next, { rooms: [roomListEntry] });
    next.onFetch(
      answer(UpdateChatRoomMemberRoleDocument, () => {
        transferred = true;
        return {
          data: {
            updateChatRoomMemberRole: {
              __typename: "UpdateChatRoomMemberRoleResponse" as const,
              member: groupMembers("MEMBER", "OWNER").edges[1].node,
            },
          },
        };
      }),
    );
    next.onFetch(answer(ChatRoomDocument, () => ({ data: { chatRoom: groupRoom() } })));
    next.onFetch(answer(ChatMessagesDocument, () => messagesPage([])));

    await authenticatedPage.goto("/en/chat?room=room-transfer");
    await authenticatedPage.getByRole("button", { name: "Members" }).click();

    await expect(
      authenticatedPage.getByRole("button", { name: "Leave Chat" }),
    ).toHaveCount(0);

    await authenticatedPage
      .getByRole("button", { name: "Transfer Ownership" })
      .click();
    await authenticatedPage
      .getByRole("alertdialog")
      .getByRole("button", { name: "Transfer Ownership" })
      .click();

    await expect(
      authenticatedPage.getByRole("button", { name: "Leave Chat" }),
    ).toBeVisible();
  });

  test("removing a member with the keyboard alone goes on at the next row", async ({
    authenticatedPage,
    next,
  }) => {
    const group = { __typename: "GroupChatRoom", id: "room-keyboard", name: "Keyboard" } as const;
    const [viewer] = groupMembers("OWNER", "MEMBER").edges;
    const others = ["Ada", "Bob", "Cy"].map((displayName) =>
      mockChatRoomMember({
        id: `member-${displayName}`,
        user: { ...CHAT_OTHER_USER, id: displayName, displayName },
        canRemove: true,
      }),
    );
    let removed: string | null = null;
    answerChatPage(next, { rooms: [mockChatRoomListNode(group)] });
    next.onFetch(
      answer(RemoveChatRoomMemberDocument, ({ input }) => {
        removed = input.userId;
        return {
          data: {
            removeChatRoomMember: { __typename: "RemoveChatRoomMemberResponse" as const },
          },
        };
      }),
    );
    answerConversations(next, [
      {
        room: mockChatRoomDetail({
          ...group,
          members: buildConnection([viewer.node, ...others]),
        }),
      },
    ]);

    await authenticatedPage.goto("/en/chat?room=room-keyboard");
    const openMembers = authenticatedPage.getByRole("button", { name: "Members" });
    await waitUntilLive(openMembers);
    await openMembers.press("Enter");
    const panel = authenticatedPage.getByRole("dialog", { name: "Members" });
    const removeButtonOf = (name: string) =>
      panel.getByRole("group", { name }).getByRole("button", { name: "Remove" });
    await removeButtonOf("Bob").press("Enter");
    const question = authenticatedPage.getByRole("alertdialog");
    await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
    await authenticatedPage.keyboard.press("Tab");
    await authenticatedPage.keyboard.press("Enter");

    await expect(question).toHaveCount(0);
    await expect(panel.getByText("Bob", { exact: true })).toHaveCount(0);
    await expect(removeButtonOf("Cy")).toBeFocused();
    expect(removed).toBe("Bob");
  });
});
