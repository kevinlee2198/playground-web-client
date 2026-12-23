// @vitest-environment node
import { expect, it } from "vitest";
import messages from "../../messages/en.json";
import { messageEntries } from "../helpers/message-entries";

const STATS_PREFIX = "game.stats.";

const ALLOWED: { keys: string[]; reason: string }[] = [
  {
    keys: [
      "nav.games",
      "settings.games.title",
    ],
    reason: "the games of the app; the settings about games",
  },
  {
    keys: [
      "nav.messages",
      "chat.thread.ariaLabel",
    ],
    reason: "the chat section of the app; the messages of one conversation",
  },
  {
    keys: [
      "profile.follow.following",
      "profile.follow.followingLabel",
    ],
    reason: "the state of the follow button; the list of people someone follows",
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
      "game.discover.distancePresets.label",
      "game.sort.field.DISTANCE",
    ],
    reason: "a filter; a backend sort field",
  },
  {
    keys: [
      "game.status.IN_PROGRESS",
      "game.media.live",
    ],
    reason: "a game being played; a video stream on air",
  },
  {
    keys: [
      "game.media.addLinkDialog.resolve",
      "game.media.addLinkDialog.previewTitle",
    ],
    reason: "the verb on the button; the noun above the result",
  },
  {
    keys: [
      "game.media.errors.urlCannotBeAccessed",
      "game.media.urlErrors.SSRF_BLOCKED",
    ],
    reason: "the fallback for an unknown reason; the text of one backend error code",
  },
  {
    keys: [
      "game.scoreboard.resultsFinalized",
      "game.success.resultsFinalized",
    ],
    reason: "the state of a game; the confirmation of an action",
  },
  {
    keys: [
      "game.success.started",
      "notificationTemplates.title.GameStartedNotification",
    ],
    reason: "the confirmation of an action; the title of a backend notification type",
  },
  {
    keys: [
      "game.visibility.name.PUBLIC",
      "settings.privacy.profileVisibilityOptions.PUBLIC",
    ],
    reason: "describes a game; describes a profile",
  },
  {
    keys: [
      "game.visibility.name.PRIVATE",
      "settings.privacy.profileVisibilityOptions.PRIVATE",
    ],
    reason: "describes a game; describes a profile",
  },
  {
    keys: [
      "game.badges.invited",
      "game.invitations.resultSuccess",
      "game.myGamesFilter.invited",
    ],
    reason: "the viewer is invited; a person was just invited; games with an invitation",
  },
  {
    keys: [
      "search.submit",
      "search.title",
    ],
    reason: "the verb on the button; the noun of the page title",
  },
  {
    keys: [
      "notifications.title",
      "settings.notifications.title",
    ],
    reason: "the list of notifications; the settings about them",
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
