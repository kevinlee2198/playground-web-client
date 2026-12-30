import type { NextFixture } from "next/experimental/testmode/playwright";
import { BlockUserDocument } from "@/features/people/actions.generated";
import { ReportDocument } from "@/features/report/actions.generated";
import type { ReportInput } from "@/graphql/inputs.generated";
import { answerChatPage, answerConversations } from "../fixtures/chat-answers";
import { serveChatEvents } from "../fixtures/chat-events";
import { answerGamePage, answerVisitedGamePage } from "../fixtures/game-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import {
  CHAT_CURRENT_USER,
  mockChatRoomDetail,
  mockTextMessage,
} from "../fixtures/mock-data/chat";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockImageMedia } from "../fixtures/mock-data/game-media";
import { nothingAllowed } from "../fixtures/mock-data/games";
import { expect, test } from "../fixtures/test-fixtures";
import { OTHER_USER_ID } from "../fixtures/test-ids";

const DANGER =
  "Someone is in danger or being threatened, or a person under 18 is at risk";
const THANKS = "Thank you. We look at every report, and at urgent ones within a day.";

function answerReport(next: NextFixture, sent: ReportInput[] = []) {
  next.onFetch(
    answer(ReportDocument, ({ input }) => {
      sent.push(input);
      return { data: { report: { __typename: "ReportResponse" as const } } };
    }),
  );
}

function answerChat(next: NextFixture) {
  answerChatPage(next);
  answerConversations(next, [
    {
      room: mockChatRoomDetail(),
      messages: [
        mockTextMessage({ id: "own", content: "See you there", user: CHAT_CURRENT_USER }),
        mockTextMessage({ id: "theirs", content: "I know where you live" }),
      ],
    },
  ]);
}

test.describe("on a phone, without a mouse", () => {
  test.skip(({ browserName }) => browserName === "firefox", "Playwright's Firefox has no isMobile");
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 667 } });

  test("a message is reported after a failure that kept the text, and then its writer is blocked", async ({
    authenticatedPage: page,
    next,
  }) => {
    const sent: ReportInput[] = [];
    await serveChatEvents(page);
    answerChat(next);
    next.onFetch(
      answer(ReportDocument, ({ input }) => {
        sent.push(input);
        return new Response(null, { status: 500 });
      }),
    );
    next.onFetch(
      answer(BlockUserDocument, ({ input }) => {
        expect(input).toEqual({ userId: OTHER_USER_ID });
        return { data: { blockUser: { __typename: "BlockUserResponse" as const } } };
      }),
    );
    await page.goto("/en/chat?room=room-1");
    const options = page.locator("#message-theirs").getByRole("button", { name: "More options" });
    await waitUntilLive(options);
    await expect(options).toHaveCSS("opacity", "1");

    await options.tap();
    await page.getByRole("menuitem", { name: "Report" }).tap();
    const dialog = page.getByRole("dialog", { name: "Report this message" });
    await dialog.getByRole("radio", { name: DANGER }).tap();
    await expect(dialog.getByText("In an emergency, call 911 first.")).toBeVisible();
    const note = dialog.getByRole("textbox", { name: "Anything we should know? (optional)" });
    await note.fill("He waited outside");
    const send = dialog.getByRole("button", { name: "Send" });
    await send.tap();

    await expect(page.getByText("Something went wrong. Try again.")).toBeVisible();
    await expect(note).toHaveValue("He waited outside");

    answerReport(next, sent);
    await send.tap();
    await expect(dialog.getByText(THANKS)).toBeVisible();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[1]).toMatchObject({
      subject: { chatMessageId: "theirs" },
      reason: "DANGER",
      note: "He waited outside",
    });

    await dialog.getByRole("button", { name: "Block Other Person" }).tap();
    await expect(page.getByText("You blocked Other Person.")).toBeVisible();
    await expect(dialog).toHaveCount(0);
  });
});

test("the keyboard alone reports a message, and comes back to its menu", async ({
  authenticatedPage: page,
  next,
}) => {
  await serveChatEvents(page);
  answerChat(next);
  answerReport(next);
  await page.goto("/en/chat?room=room-1");
  const options = page.locator("#message-theirs").getByRole("button", { name: "More options" });
  await waitUntilLive(options);

  await options.press("Enter");
  await page.getByRole("menuitem", { name: "Report" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Report this message" });
  await dialog.getByRole("button", { name: "Send" }).press("Enter");
  await expect(dialog.getByRole("radio", { name: DANGER })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(dialog.getByRole("radio", { name: "An intimate picture" })).toBeChecked();
  await dialog.getByRole("button", { name: "Send" }).press("Enter");

  await expect(dialog.getByText(THANKS)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Block Other Person" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await expect(dialog).toHaveCount(0);
  await expect(options).toBeFocused();
});

test("a visitor of a game sees no Report", async ({ unauthenticatedPage: page, next }) => {
  answerVisitedGamePage(next, {
    ...nothingAllowed,
    media: buildConnection([mockImageMedia({ title: "My Photo", addedBy: { id: OTHER_USER_ID } })]),
  });
  await page.goto("/en/game/game-1");
  await waitUntilLive(page.getByRole("link", { name: "My Photo" }));

  await expect(page.getByRole("button", { name: /report/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More options" })).toHaveCount(0);
});

test("somebody who only looks at a game can report it and a picture in it", async ({
  authenticatedPage: page,
  next,
}) => {
  const sent: ReportInput[] = [];
  answerGamePage(next, {
    ...nothingAllowed,
    media: buildConnection([mockImageMedia({ title: "My Photo", addedBy: { id: OTHER_USER_ID } })]),
  });
  answerReport(next, sent);
  await page.goto("/en/game/game-1");
  const options = page.getByRole("button", { name: "More options" });
  await waitUntilLive(options);

  await options.click();
  await page.getByRole("menuitem", { name: "Report" }).click();
  const game = page.getByRole("dialog", { name: "Report this game" });
  await game.getByText("Something else that breaks the rules").click();
  await game.getByRole("button", { name: "Send" }).click();
  await expect(game.getByText(THANKS)).toBeVisible();
  await game.getByText("Close", { exact: true }).first().click();
  await expect(game).toHaveCount(0);

  await page.getByRole("button", { name: "Report this picture" }).click();
  const picture = page.getByRole("dialog", { name: "Report this picture" });
  await picture.getByText("An intimate picture").click();
  await picture.getByRole("button", { name: "Send" }).click();
  await expect(picture.getByText(THANKS)).toBeVisible();

  expect(sent).toMatchObject([
    { subject: { gameId: "game-1" }, reason: "OTHER" },
    { subject: { gameMediaId: "media-img-1" }, reason: "INTIMATE_IMAGE" },
  ]);
});
