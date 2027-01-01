import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { NotificationsDocument } from "@/features/notifications/reads/notifications.generated";
import { GroupPageDocument } from "@/features/group/group-page.generated";
import { LeaguePageDocument } from "@/features/league/league-page.generated";
import {
  AcceptInvitationDocument,
  DeclineInvitationDocument,
} from "@/features/membership/actions.generated";
import { ReadNotificationsDocument } from "@/features/notifications/actions.generated";
import {
  ApproveFollowRequestDocument,
  DeclineFollowRequestDocument,
} from "@/features/people/actions.generated";
import type { NotificationEntryFragment } from "@/features/notifications/notification-item.generated";
import { GameAnswer, GameStatus, SportType } from "@/graphql/enums.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerGamePage } from "../fixtures/game-answers";
import { answerFeed } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockFollowRequestNotification } from "../fixtures/mock-data/follow-requests";
import { mockGame, startInNewYork } from "../fixtures/mock-data/games";
import {
  AUTUMN_LEAGUE,
  mockInvitationNotification,
  TUESDAY_HOOPS,
} from "../fixtures/mock-data/membership-notifications";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { noticeOfReported } from "../fixtures/mock-data/result-notices";
import { serveNotificationEvents } from "../fixtures/notification-events";

function answerGroupWithGames(next: NextFixture) {
  answerGroup(next);
  answerGroupGames(next);
}

function answerLeagueWithSeason(next: NextFixture) {
  answerLeague(next);
  answerSeason(next);
}

const started: NotificationEntryFragment = {
  __typename: "GameStartedNotification",
  id: "notif-started",
  isRead: false,
  createdDate: "2026-12-26T09:00:00.123456Z",
  game: null,
};

const invitation: NotificationEntryFragment = {
  __typename: "GameInvitationReceivedNotification",
  id: "notif-invitation",
  isRead: false,
  createdDate: "2026-12-26T08:00:00.654321Z",
  inviter: { displayName: "Other User" },
  game: null,
};

const missed: NotificationEntryFragment = {
  __typename: "NewFollowerNotification",
  id: "notif-missed",
  isRead: false,
  createdDate: "2026-12-26T10:00:00.000789Z",
  follower: { username: "newcomer", displayName: "New Comer" },
};

const followRequest = mockFollowRequestNotification();

function read(notification: NotificationEntryFragment): NotificationEntryFragment {
  return { ...notification, isRead: true };
}

function answerNotifications(next: NextFixture, entries: () => NotificationEntryFragment[]) {
  next.onFetch(
    answer(NotificationsDocument, () => ({ data: { notifications: buildConnection(entries()) } })),
  );
}

function answerMarking(next: NextFixture) {
  const dates: string[] = [];
  next.onFetch(
    answer(ReadNotificationsDocument, ({ input }) => {
      dates.push(input.upTo);
      return { data: { readNotifications: { __typename: "ReadNotificationsResponse" as const } } };
    }),
  );
  return dates;
}

async function marking(page: Page, { createdDate }: NotificationEntryFragment) {
  const response = await page.waitForResponse((response) =>
    Boolean(response.request().postData()?.includes(createdDate)),
  );
  expect(await response.text()).toContain('"kind":"worked"');
}

test.describe("Notifications", () => {
  test("[CRITICAL] opening the bell marks all as read, and the server's number goes", async ({
    authenticatedPage,
    next,
  }) => {
    const notificationEvents = await serveNotificationEvents(authenticatedPage);
    answerNotifications(next, () => [started, invitation]);
    const markedDates = answerMarking(next);
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const bell = authenticatedPage.getByRole("button", { name: "Notifications" });
    const events = await notificationEvents.subscription();
    events.unread(12);
    await expect(bell).toHaveAccessibleName("Notifications, 9+ new");
    await expect(bell.getByText("9+", { exact: true })).toBeVisible();

    const marks = marking(authenticatedPage, started);
    await bell.click();
    await marks;
    expect(markedDates).toEqual(["2026-12-26T09:00:00.123456Z"]);
    events.unread(0);
    await authenticatedPage.keyboard.press("Escape");

    await expect(authenticatedPage.getByRole("dialog")).toHaveCount(0);
    await expect(bell).toHaveAccessibleName("Notifications");
  });

  test("what was new keeps its mark when live updates start again and the open list is read again", async ({
    authenticatedPage,
    next,
  }) => {
    const notificationEvents = await serveNotificationEvents(authenticatedPage);
    let entries: NotificationEntryFragment[] = [started, invitation];
    answerNotifications(next, () => entries);
    const markedDates = answerMarking(next);
    answerFeed(next);
    await authenticatedPage.goto("/en");
    const events = await notificationEvents.subscription();
    events.unread(2);
    const bell = authenticatedPage.getByRole("button", { name: "Notifications" });
    await expect(bell).toHaveAccessibleName("Notifications, 2 new");
    const marksFirst = marking(authenticatedPage, started);
    await bell.click();
    await marksFirst;
    const marksOfNew = authenticatedPage.getByRole("dialog").getByText("New", { exact: true });
    await expect(marksOfNew).toHaveCount(2);

    entries = [missed, read(started), read(invitation)];
    const marksMissed = marking(authenticatedPage, missed);
    events.fail("UNAVAILABLE");
    (await notificationEvents.subscription(2)).unread(1);
    await marksMissed;

    await expect(marksOfNew).toHaveCount(3);
    expect(markedDates).toEqual([started.createdDate, missed.createdDate]);
  });

  test("a follow request is approved in the bell, which stays open and keeps the keyboard at the entry", async ({
    authenticatedPage,
    next,
  }) => {
    answerNotifications(next, () => [followRequest]);
    next.onFetch(
      answer(ApproveFollowRequestDocument, ({ input }, headers) => {
        expect(input).toEqual({ requestId: "request-alice" });
        expect(headers.has("authorization")).toBe(true);
        return {
          data: { approveFollowRequest: { __typename: "ApproveFollowRequestResponse" as const } },
        };
      }),
    );
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await authenticatedPage.getByRole("button", { name: "Notifications" }).click();
    const panel = authenticatedPage.getByRole("dialog");

    await panel.getByRole("button", { name: "Approve Alice" }).press("Enter");
    await expect(panel.getByText("Approved", { exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Approve Alice" })).toHaveCount(0);
    await expect(panel.getByRole("link", { name: /Approved$/ })).toBeFocused();
  });

  test("the keyboard stays on Decline when it failed, and goes to the entry when the request is gone", async ({
    authenticatedPage,
    next,
  }) => {
    let entry = followRequest;
    let attempts = 0;
    answerNotifications(next, () => [entry]);
    next.onFetch(
      answer(DeclineFollowRequestDocument, () => {
        attempts += 1;
        if (attempts === 1) return new Response(null, { status: 500 });
        entry = { ...followRequest, followRequest: null };
        return {
          data: {
            declineFollowRequest: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await authenticatedPage.getByRole("button", { name: "Notifications" }).click();
    const panel = authenticatedPage.getByRole("dialog");
    const decline = panel.getByRole("button", { name: "Decline Alice" });

    await decline.press("Enter");
    await expect(authenticatedPage.getByText("Something went wrong. Try again.")).toBeVisible();
    await expect(decline).toBeEnabled();
    await expect(decline).toBeFocused();

    await authenticatedPage.keyboard.press("Enter");
    await expect(
      panel.getByRole("link", { name: /Already answered or withdrawn$/ }),
    ).toBeFocused();
  });

  for (const { kind, community, answerPage } of [
    { kind: "group", community: TUESDAY_HOOPS, answerPage: answerGroupWithGames },
    { kind: "league", community: AUTUMN_LEAGUE, answerPage: answerLeagueWithSeason },
  ]) {
    test(`Join in the bell, then the link to the ${kind} puts the keyboard at its name`, async ({
      authenticatedPage: page,
      next,
    }) => {
      answerNotifications(next, () => [mockInvitationNotification({ community })]);
      next.onFetch(
        answer(AcceptInvitationDocument, (variables) => {
          expect(variables).toEqual({ invitationId: "invitation-1" });
          return {
            data: { acceptInvitation: { __typename: "AcceptInvitationResponse" as const } },
          };
        }),
      );
      answerFeed(next);
      await page.goto("/en");
      await page.getByRole("button", { name: "Notifications" }).click();
      const panel = page.getByRole("dialog");

      await panel.getByRole("button", { name: `Join ${community.name}` }).press("Enter");
      await expect(panel.getByText("You joined", { exact: true })).toBeVisible();
      const link = panel.getByRole("link", { name: `Go to ${community.name}` });
      await expect(link).toBeFocused();

      answerPage(next);
      await page.addStyleTag({
        content: "[data-slot=popover-content][data-closed] { animation-duration: 3s !important; }",
      });
      await link.press("Enter");
      await expect(page).toHaveURL(`/en/${kind}/${community.id}`);
      await expect(panel).toHaveCount(0);
      await expect(
        page.getByRole("heading", { level: 1, name: community.name }),
      ).toBeFocused();
    });
  }

  test("who joins in the bell on the page of a hidden group gets to the group by the link", async ({
    authenticatedPage: page,
    next,
  }) => {
    answerNotifications(next, () => [mockInvitationNotification()]);
    next.onFetch(answer(GroupPageDocument, () => ({ data: { group: null } })));
    next.onFetch(
      answer(AcceptInvitationDocument, () => {
        answerGroupWithGames(next);
        return {
          data: { acceptInvitation: { __typename: "AcceptInvitationResponse" as const } },
        };
      }),
    );
    await page.goto("/en/group/group-1");
    await expect(page.getByRole("heading", { level: 1, name: "404" })).toBeVisible();
    await page.getByRole("button", { name: "Notifications" }).click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name: "Join Tuesday Hoops" }).press("Enter");

    await panel.getByRole("link", { name: "Go to Tuesday Hoops" }).press("Enter");

    await expect(page.getByRole("heading", { level: 1, name: "Tuesday Hoops" })).toBeVisible();
    await expect(page.getByText("No games yet")).toBeVisible();
    await expect(panel).toHaveCount(0);
  });

  test("the keyboard stays at an invitation that is declined, and at one that is not open any more", async ({
    authenticatedPage: page,
    next,
  }) => {
    const second = { id: "notif-second", community: AUTUMN_LEAGUE };
    let isOpen = true;
    answerNotifications(next, () => [
      mockInvitationNotification(),
      mockInvitationNotification({
        ...second,
        invitation: isOpen ? { id: "invitation-2" } : null,
      }),
    ]);
    next.onFetch(
      answer(DeclineInvitationDocument, ({ invitationId }) => {
        if (invitationId === "invitation-1") {
          return {
            data: { declineInvitation: { __typename: "DeclineInvitationResponse" as const } },
          };
        }
        isOpen = false;
        return {
          data: {
            declineInvitation: { __typename: "RefusedError" as const, reference: "reference-1" },
          },
        };
      }),
    );
    answerFeed(next);
    await page.goto("/en");
    await page.getByRole("button", { name: "Notifications" }).click();
    const panel = page.getByRole("dialog");

    await panel.getByRole("button", { name: "Decline Tuesday Hoops" }).press("Enter");
    const declined = panel.getByText("Declined", { exact: true });
    await expect(declined).toBeVisible();
    await expect(panel.locator(":focus")).toContainText("Declined");

    await panel.getByRole("button", { name: "Decline Autumn League" }).press("Enter");
    await expect(panel.getByText("Already answered or withdrawn")).toBeVisible();
    const link = panel.getByRole("link", { name: "Go to Autumn League" });
    await expect(link).toBeFocused();
    await expect(declined).toBeVisible();

    next.onFetch(answer(LeaguePageDocument, () => ({ data: { league: null } })));
    await link.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "404" })).toBeFocused();
  });

  test("what the app asks and tells about a game leads to that game", async ({
    authenticatedPage: page,
    next,
  }) => {
    const { startDate, localStart, timeZone } = startInNewYork(
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    );
    const plan = {
      sportType: SportType.SOCCER,
      gameStatus: GameStatus.SCHEDULED,
      startDate,
      localStart,
      startDay: null,
      timeZone,
    };
    const entry = { isRead: true, createdDate: "2026-12-26T09:00:00.123456Z" };
    const isIn = { answer: GameAnswer.IN };
    const answers = { count: { in: 9 } };
    const notices: [string, RegExp, NotificationEntryFragment][] = [
      [
        "question",
        /Soccer: Are you in on .+\?/,
        {
          __typename: "GameQuestionNotification",
          id: "notif-question",
          ...entry,
          game: { ...plan, id: "question", viewerAthlete: null },
        },
      ],
      [
        "reminder",
        /Soccer: Tomorrow .+\. 9 in\. Still coming\?/,
        {
          __typename: "GameReminderNotification",
          id: "notif-reminder",
          ...entry,
          game: { ...plan, id: "reminder", kind: null, viewerAthlete: isIn, answers },
        },
      ],
      [
        "changed",
        /You're in: Soccer, /,
        {
          __typename: "YourAnswerChangedNotification",
          id: "notif-changed",
          ...entry,
          answer: GameAnswer.IN,
          changedBy: null,
          games: [{ ...plan, id: "changed", viewerAthlete: isIn }],
        },
      ],
      [
        "free",
        /Soccer, .+: A place came free/,
        {
          __typename: "PlaceFreeNotification",
          id: "notif-free",
          ...entry,
          game: { ...plan, id: "free" },
        },
      ],
      [
        "cannot",
        /Soccer, .+: Ben can't make it\. 9 of 10 in\./,
        {
          __typename: "AthleteCannotComeNotification",
          id: "notif-cannot",
          ...entry,
          user: { displayName: "Ben" },
          game: { ...plan, id: "cannot", places: 10, answers },
        },
      ],
      [
        "reported",
        /Reds 21, Blues 18\. Right\? Final \w+day \d+:05\s[AP]M unless somebody objects\./,
        noticeOfReported({
          ...entry,
          game: { id: "reported", result: { waiting: { countsAt: "2027-01-08T19:05:00Z" } } },
        }),
      ],
    ];
    answerNotifications(next, () => notices.map(([, , notice]) => notice));
    answerFeed(next);
    await page.goto("/en");
    const panel = page.getByRole("dialog");

    for (const [id, sentence] of notices) {
      const court = `Court of ${id}`;
      answerGamePage(next, { id, place: { ...mockGame().place!, name: court } });
      await page.getByRole("button", { name: "Notifications" }).click();
      await expect(panel.getByRole("link")).toHaveCount(notices.length);
      await panel.getByRole("link", { name: sentence }).click();

      await expect(page).toHaveURL(`/en/game/${id}`);
      await expect(page.getByRole("main").getByText(court).first()).toBeVisible();
    }
  });

  test("[CRITICAL] a started game and an invitation whose game is gone keep their sentences, without links", async ({
    authenticatedPage,
    next,
  }) => {
    answerNotifications(next, () => [started, invitation].map(read));
    answerFeed(next);
    await authenticatedPage.goto("/en");
    await authenticatedPage
      .getByRole("button", { name: "Notifications" })
      .click();

    const panel = authenticatedPage.getByRole("dialog");
    await expect(panel.getByText("Game Started")).toBeVisible();
    await expect(panel.getByText("A game has started")).toBeVisible();
    await expect(panel.getByText("Game Invitation")).toBeVisible();
    await expect(
      panel.getByText("Other User invited you to a game", { exact: true }),
    ).toBeVisible();
    await expect(panel.getByText("You have a new notification")).toHaveCount(0);
    await expect(panel.getByRole("link")).toHaveCount(0);
  });
});
