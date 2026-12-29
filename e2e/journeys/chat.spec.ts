import { expect, test } from "@playwright/test";
import { ChatEventsDocument } from "@/features/chat/chat-events.generated";
import { as } from "../helpers/data";
import { openLive } from "../helpers/live";
import { makePerson } from "../helpers/people";
import { signIn } from "../helpers/sign-in";

test(
  "a chat message shows on the other person's page at once",
  { tag: "@engines" },
  async ({ page: annsPage, browser }) => {
    const [ann, ben] = await Promise.all([makePerson("Ann"), makePerson("Ben")]);
    await as(ann).follow(ben);
    await as(ben).follow(ann);
    const chat = `/en/chat?room=${await as(ann).openChatWith(ben)}`;
    const text = "See you at the court";
    await using bensPage = await browser.newPage();
    const annsMessages = annsPage.getByLabel("Messages", { exact: true });
    const bensMessages = bensPage.getByLabel("Messages", { exact: true });
    const refusal = annsPage.locator('[data-slot="toast"]');

    await bensPage.goto("/en/games");
    await signIn(bensPage, ben);
    const { starts, received } = await openLive(bensPage, chat, ChatEventsDocument);
    await expect(bensMessages).toBeVisible();

    await annsPage.goto("/en/games");
    await signIn(annsPage, ann);
    await openLive(annsPage, chat, ChatEventsDocument);
    // In WebKit, fill() sends no key events, and an answer that arrives with it can undo the text.
    await annsPage.getByPlaceholder("Type a message…").pressSequentially(text);
    await annsPage.getByRole("button", { name: "Send", exact: true }).click();
    await expect(annsMessages.getByText(text).or(refusal)).toBeVisible();
    expect(await refusal.allInnerTexts(), "the app should not refuse the message").toEqual([]);

    await expect(bensMessages.getByText(text)).toBeVisible();
    expect(starts(), "the message should come as an event, not with a new start").toBe(1);
    expect(received(), "the message should come as an event, not by reading again").toContain(
      "ChatMessageSentEvent",
    );
  },
);
