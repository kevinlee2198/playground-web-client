import { http, HttpResponse } from "msw";

import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockMeResponse } from "../fixtures/mock-data/me";
import {
  CHAT_CURRENT_USER,
  CHAT_OTHER_USER,
  mockChatConversationHandler,
  mockChatRoomDetail,
  mockChatRoomListNode,
  mockEmptyChatRoomsResponse,
  mockTextMessage,
  PNG_1X1_BASE64,
} from "../fixtures/mock-data/chat";

test.use({ timezoneId: "America/New_York" });

const chatRoomsError = () => ({
  data: null,
  errors: [{ message: "Server error", extensions: { classification: "INTERNAL_ERROR" } }],
});

test.describe("Chat Page", () => {
  test("[CRITICAL] unauthenticated: redirects to /", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/chat");
    await expect(unauthenticatedPage).toHaveURL(/\/en\/?$/);
  });

  test("[CRITICAL] authenticated: chat layout renders", async ({
    authenticatedPage,
  }) => {
    await authenticatedPage.goto("/en/chat");
    await expect(authenticatedPage).toHaveURL(/\/en\/chat/);
    await expect(authenticatedPage.locator("body")).toBeVisible();
    await expect(authenticatedPage.getByText(CHAT_OTHER_USER.displayName)).toBeVisible();
  });

  test("authenticated: error state when rooms fail to load", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(withMeGuard(chatRoomsError));
    await authenticatedPage.goto("/en/chat");
    await expect(authenticatedPage).toHaveURL(/\/en\/chat/);
  });

  test("authenticated: empty state when no chat rooms", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(withMeGuard(mockEmptyChatRoomsResponse));
    await authenticatedPage.goto("/en/chat");
    await expect(authenticatedPage).toHaveURL(/\/en\/chat/);
    await expect(authenticatedPage.getByText("No conversations yet.")).toBeVisible();
  });

  test("day separators render at a day boundary and the send flow still works", async ({
    authenticatedPage,
    msw,
  }) => {
    const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
    const nowUtc = new Date();
    const anchorUtc = Date.UTC(
      nowUtc.getUTCFullYear(),
      nowUtc.getUTCMonth(),
      nowUtc.getUTCDate(),
      16,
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

    const room = mockChatRoomDetail({
      id: "room-day-boundary",
      chatMessages: {
        edges: [
          { cursor: "msg-older-day", node: olderMessage },
          { cursor: "msg-today", node: todayMessage },
        ],
        pageInfo: { hasPreviousPage: false, startCursor: null },
      },
    });
    const roomListEntry = mockChatRoomListNode({
      id: "room-day-boundary",
      chatMessages: { edges: [{ node: todayMessage }] },
    });

    msw.use(mockChatConversationHandler({ roomListEntry, room }));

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
      timeZone: "UTC",
    }).format(new Date(olderTimestamp));
    await expect(daySeparators.nth(0)).toContainText(expectedOlderLabel);
    await expect(daySeparators.nth(1)).toHaveText("Today");

    await expect(daySeparators.nth(0)).toHaveAttribute("aria-hidden", "true");
    // Element-level (not role-based) query: aria-hidden empties the a11y
    // tree, so getByRole would count 0 regardless — check real DOM instead.
    await expect(daySeparators.nth(0).locator("button, a")).toHaveCount(0);

    await authenticatedPage
      .getByPlaceholder("Type a message...")
      .fill("Sending after the separators");
    await authenticatedPage.getByRole("button", { name: "Send" }).click();
    await expect(
      thread.getByText("Sending after the separators"),
    ).toBeVisible();
  });

  test("a captioned media message can be sent and renders with its caption", async ({
    authenticatedPage,
    msw,
  }) => {
    const room = mockChatRoomDetail({
      id: "room-media-caption",
      chatMessages: { edges: [], pageInfo: { hasPreviousPage: false, startCursor: null } },
    });
    const roomListEntry = mockChatRoomListNode({ id: "room-media-caption" });

    msw.use(mockChatConversationHandler({ roomListEntry, room }));

    // The browser's PUT to the upload URL is outside MSW; intercept it here.
    let putCalled = false;
    let putMethod: string | undefined;
    let putContentType: string | undefined;
    let putIfNoneMatch: string | undefined;
    await authenticatedPage.route("**/test-s3-put", (route) => {
      putCalled = true;
      putMethod = route.request().method();
      putContentType = route.request().headers()["content-type"];
      putIfNoneMatch = route.request().headers()["if-none-match"];
      return route.fulfill({ status: 200 });
    });

    await authenticatedPage.goto("/en/chat?room=room-media-caption");

    await expect(authenticatedPage.getByPlaceholder("Type a message...")).toBeVisible();

    await authenticatedPage.locator('input[type="file"]').setInputFiles({
      name: "photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(PNG_1X1_BASE64, "base64"),
    });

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
    msw,
  }) => {
    const room = mockChatRoomDetail({
      id: "room-media-rejected",
      chatMessages: { edges: [], pageInfo: { hasPreviousPage: false, startCursor: null } },
    });
    const roomListEntry = mockChatRoomListNode({ id: "room-media-rejected" });

    msw.use(
      mockChatConversationHandler({
        roomListEntry,
        room,
        sendChatMessage: {
          data: {
            sendChatMessage: {
              __typename: "UploadRejectedError",
              reason: "CONTENT_MISMATCH",
            },
          },
        },
      }),
    );
    await authenticatedPage.route("**/test-s3-put", (route) =>
      route.fulfill({ status: 200 }),
    );

    await authenticatedPage.goto("/en/chat?room=room-media-rejected");
    await expect(authenticatedPage.getByPlaceholder("Type a message...")).toBeVisible();

    await authenticatedPage.locator('input[type="file"]').setInputFiles({
      name: "photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(PNG_1X1_BASE64, "base64"),
    });
    const caption = authenticatedPage.getByPlaceholder("Add a caption…");
    await caption.fill("Keep this caption");
    await authenticatedPage.getByRole("button", { name: "Send" }).click();

    await expect(
      authenticatedPage.getByText("This file isn't a valid image or video."),
    ).toBeVisible();
    await expect(caption).toHaveValue("Keep this caption");
    await expect(authenticatedPage.getByText("photo.png")).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: "Remove attachment" }),
    ).toBeVisible();
  });

  test("loading older same-day history preserves scroll position (no visual jump)", async ({
    authenticatedPage,
    msw,
  }) => {
    const initialCount = 40;
    const initialMessages = Array.from({ length: initialCount }, (_, i) => {
      const createdDate = new Date(
        Date.parse("2025-06-10T14:00:00Z") + i * 2 * 60 * 1000,
      ).toISOString();
      return mockTextMessage({
        id: `msg-${i}`,
        createdDate,
        content: `Message number ${i}`,
        user: CHAT_OTHER_USER,
      });
    });

    const olderCount = 10;
    const olderMessages = Array.from({ length: olderCount }, (_, i) => {
      const createdDate = new Date(
        Date.parse("2025-06-10T12:00:00Z") + i * 2 * 60 * 1000,
      ).toISOString();
      return mockTextMessage({
        id: `msg-old-${i}`,
        createdDate,
        content: `Older message number ${i}`,
        user: CHAT_OTHER_USER,
      });
    });

    const room = mockChatRoomDetail({
      id: "room-scroll-preserve",
      chatMessages: {
        edges: initialMessages.map((node) => ({ cursor: node.id, node })),
        pageInfo: { hasPreviousPage: true, startCursor: "msg-0" },
      },
    });
    const roomListEntry = mockChatRoomListNode({ id: "room-scroll-preserve" });

    msw.use(
      mockChatConversationHandler({
        roomListEntry,
        room,
        olderMessages: {
          cursor: "msg-0",
          chatMessages: {
            edges: olderMessages.map((node) => ({ cursor: node.id, node })),
            pageInfo: { hasPreviousPage: false, startCursor: null },
          },
        },
      }),
    );

    // Hold the older-page response until the test has captured its
    // pre-prepend baseline — a fast round-trip can otherwise prepend before
    // the baseline is measured (observed on WebKit in CI). Registered AFTER
    // the factory so it runs FIRST (the msw fixture unshifts handlers): it
    // awaits the gate for the older-page request only, then returns
    // undefined so the request falls through to the factory handler above
    // (documented MSW fall-through; awaited resolvers delay the chain).
    const olderPageGate = Promise.withResolvers<void>();
    msw.use(
      http.post("*/graphql", async ({ request }) => {
        // clone(): the factory handler reads this same Request body next.
        const body = (await request.clone().json()) as { query: string };
        if (body.query.includes('before: "msg-0"')) {
          await olderPageGate.promise;
        }
        return undefined;
      }),
    );

    await authenticatedPage.goto("/en/chat?room=room-scroll-preserve");

    await expect(authenticatedPage.getByText("Message number 39")).toBeVisible();

    const viewport = authenticatedPage.locator(
      '[data-slot="message-scroller-viewport"]',
    );
    await expect(viewport).toBeVisible();

    await expect(viewport).toHaveAttribute("data-scrollable", /start/);

    // Scroll to the top with a trusted KEYBOARD gesture, not a wheel or a
    // raw `scrollTop` write. The viewport is a focusable region
    // (tabIndex=0) and the primitive's own onKeyDown handler counts Home as
    // user scroll intent — releasing follow-bottom mode before the engine's
    // native jump to top. Wheel gestures are engine-dependent here:
    // Firefox's synthesized wheels never reach the React onWheel handler,
    // so follow-bottom keeps re-pinning and fights the scroll (observed in
    // CI as the viewport stranded mid-scroll with data-autoscrolling set).
    await viewport.focus();
    await expect(async () => {
      await authenticatedPage.keyboard.press("Home");
      expect(
        await viewport.evaluate((el) => el.scrollTop),
      ).toBeLessThanOrEqual(100);
    }).toPass({ timeout: 10_000 });

    await expect(viewport).not.toHaveAttribute("data-scrollable", /start/);

    const snapshot = await viewport.evaluate((el) => ({
      before: el.scrollHeight - el.scrollTop,
      olderAlreadyRendered: Array.from(
        el.querySelectorAll('[data-slot="message-scroller-item"]'),
      ).some((item) => item.textContent?.includes("Older message number 9")),
    }));
    expect(snapshot.olderAlreadyRendered).toBe(false);
    const before = snapshot.before;

    olderPageGate.resolve();

    await expect(
      authenticatedPage.getByText("Older message number 9"),
    ).toBeVisible();

    const after = await viewport.evaluate(
      (el) => el.scrollHeight - el.scrollTop,
    );
    expect(Math.abs(after - before)).toBeLessThanOrEqual(100);
  });

  const groupMembers = (viewerRole: string, otherRole: string) => ({
    edges: [
      {
        cursor: "member-1",
        node: {
          id: "member-1",
          user: CHAT_CURRENT_USER,
          role: viewerRole,
          joinedDate: new Date().toISOString(),
        },
      },
      {
        cursor: "member-2",
        node: {
          id: "member-2",
          user: CHAT_OTHER_USER,
          role: otherRole,
          joinedDate: new Date().toISOString(),
        },
      },
    ],
    pageInfo: { hasNextPage: false, endCursor: null },
  });

  test("group room with no membership flags hides Leave and Add", async ({
    authenticatedPage,
    msw,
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

    msw.use(mockChatConversationHandler({ roomListEntry, room }));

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

  test("DM with sendMessage false shows the disabled banner", async ({
    authenticatedPage,
    msw,
  }) => {
    const room = mockChatRoomDetail({
      id: "room-dm-disabled",
      viewerCan: {
        sendMessage: false,
        addMember: false,
        removeMember: false,
        rename: false,
        leave: false,
        updateMemberRole: false,
      },
    });
    const roomListEntry = mockChatRoomListNode({ id: "room-dm-disabled" });

    msw.use(mockChatConversationHandler({ roomListEntry, room }));

    await authenticatedPage.goto("/en/chat?room=room-dm-disabled");

    await expect(
      authenticatedPage.getByRole("status").filter({
        hasText: "You can no longer send messages to this person",
      }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByPlaceholder("Type a message..."),
    ).toHaveCount(0);
  });

  test("group room with sendMessage false shows the disabled message", async ({
    authenticatedPage,
    msw,
  }) => {
    const room = mockChatRoomDetail({
      __typename: "GroupChatRoom",
      id: "room-group-disabled",
      name: "Muted Group",
      viewerCan: {
        sendMessage: false,
        addMember: false,
        removeMember: false,
        rename: false,
        leave: true,
        updateMemberRole: false,
      },
    });
    const roomListEntry = mockChatRoomListNode({
      __typename: "GroupChatRoom",
      id: "room-group-disabled",
      name: "Muted Group",
    });

    msw.use(mockChatConversationHandler({ roomListEntry, room }));

    await authenticatedPage.goto("/en/chat?room=room-group-disabled");

    await expect(
      authenticatedPage.getByRole("status").filter({
        hasText: "You can't send messages in this conversation.",
      }),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByPlaceholder("Type a message..."),
    ).toHaveCount(0);
  });

  test("owner sees Leave after transferring ownership", async ({
    authenticatedPage,
    msw,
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
        viewerCan: {
          sendMessage: true,
          addMember: false,
          removeMember: false,
          rename: false,
          leave: transferred,
          updateMemberRole: !transferred,
        },
        members: transferred
          ? groupMembers("MEMBER", "OWNER")
          : groupMembers("OWNER", "ADMIN"),
      });

    msw.use(
      http.post("*/graphql", async ({ request }) => {
        const { query } = (await request.json()) as { query: string };
        if (/\bme\s*\{/.test(query)) {
          return HttpResponse.json(mockMeResponse());
        }
        if (query.includes("updateChatRoomMemberRole")) {
          transferred = true;
          return HttpResponse.json({
            data: {
              updateChatRoomMemberRole: {
                __typename: "UpdateChatRoomMemberRoleResponse",
                member: { id: "member-2", role: "OWNER" },
              },
            },
          });
        }
        if (/\bchatRooms\b/.test(query)) {
          return HttpResponse.json({
            data: { chatRooms: buildConnection([roomListEntry]) },
          });
        }
        if (/\bchatRoom\b/.test(query)) {
          return HttpResponse.json({ data: { chatRoom: groupRoom() } });
        }
        return HttpResponse.json({ data: {} });
      }),
    );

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
      authenticatedPage.getByText("Ownership transferred successfully"),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByRole("button", { name: "Leave Chat" }),
    ).toBeVisible();
  });
});
