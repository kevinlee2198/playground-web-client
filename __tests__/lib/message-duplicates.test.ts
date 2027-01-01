// @vitest-environment node
import { expect, it } from "vitest";
import messages from "../../messages/en.json";
import { messageEntries } from "../helpers/message-entries";

const STATS_PREFIX = "stats.";

const ALLOWED: { keys: string[]; reason: string }[] = [
  {
    keys: [
      "nav.messages",
      "chat.thread.ariaLabel",
    ],
    reason: "the chat section of the app; the messages of one conversation",
  },
  {
    keys: ["block.blockPerson", "block.confirmTitle"],
    reason: "a button; the question asked before blocking",
  },
  {
    keys: ["common.actions.removePerson", "membership.remove.title"],
    reason: "a button; the question asked before removing",
  },
  {
    keys: ["membership.link.end", "membership.link.endTitle"],
    reason: "a button; the question asked before ending the link",
  },
  {
    keys: ["groups.weekly.otherDays.action", "groups.weekly.otherDays.title"],
    reason: "a button; the question asked before ending the old weekly game",
  },
  {
    keys: [
      "follow.following",
      "follow.followingLabel",
    ],
    reason: "the state of the follow button; the list of people someone follows",
  },
  {
    keys: ["game.result.takeBack", "invitations.takeBack"],
    reason: "a button under a score, in title case; a small button in a list of people",
  },
  {
    keys: ["game.answers.bring.team", "leagues.table.team"],
    reason: "a form field; the heading of a column",
  },
  {
    keys: [
      "game.form.startDate",
      "game.sort.field.START_DATE",
    ],
    reason: "a form field; a backend sort field",
  },
  {
    keys: [
      "game.filters.gameStatus",
      "game.sort.field.GAME_STATUS",
    ],
    reason: "a filter; a backend sort field",
  },
  {
    keys: [
      "media.addLinkDialog.resolve",
      "media.addLinkDialog.previewTitle",
    ],
    reason: "the verb on the button; the noun above the result",
  },
  {
    keys: [
      "game.statusAriaLabel.CANCELLED",
      "notifications.templates.title.GameCancelledNotification",
    ],
    reason: "the state a screen reader reads on a game; the title of a notification",
  },
  {
    keys: [
      "game.answers.lists.notAnswered",
      "game.myGamesFilter.notAnswered",
    ],
    reason: "people who have not answered; games the viewer has not answered",
  },
  {
    keys: [
      "search.submit",
      "search.title",
    ],
    reason: "the verb on the button; the noun of the page title",
  },
  {
    keys: ["game.answers.lists.waiting", "report.staff.view.waiting"],
    reason: "people who wait for a place in a game; reports nobody decided yet",
  },
  {
    keys: ["groups.tabs.results", "search.results"],
    reason: "the played games of a group; what a search found",
  },
  {
    keys: ["profile.message", "report.staff.kind.CHAT_MESSAGE"],
    reason: "the verb on the button; the noun for what was reported",
  },
];

function normalized(text: string): string {
  return text.toLowerCase().replace(/[\s.…!?:]+$/, "");
}

function joined(keys: string[]): string {
  return keys.toSorted().join(", ");
}

function repeatedTexts(): Map<string, string> {
  const entriesByText = Map.groupBy(
    messageEntries(messages).filter(({ key }) => !key.startsWith(STATS_PREFIX)),
    ({ text }) => normalized(text),
  );
  return new Map(
    [...entriesByText]
      .filter(([, entries]) => entries.length > 1)
      .map(([text, entries]) => [joined(entries.map(({ key }) => key)), text]),
  );
}

const allowed = new Set(ALLOWED.map(({ keys }) => joined(keys)));

it("has no text under two keys", () => {
  expect(
    [...repeatedTexts()]
      .filter(([keys]) => !allowed.has(keys))
      .map(([keys, text]) => `"${text}": ${keys}`),
    "messages/en.json has the same text under several keys. Keep one key and use it everywhere " +
      "(a button word, a busy state or a general message belongs in common). If the texts do " +
      "different jobs, add the keys to ALLOWED in this test with the reason",
  ).toEqual([]);
});

it("allows only texts that are still repeated", () => {
  const repeated = repeatedTexts();
  expect(
    [...allowed].filter((keys) => !repeated.has(keys)),
    "these keys no longer share one text: remove or correct their entry in ALLOWED",
  ).toEqual([]);
});
