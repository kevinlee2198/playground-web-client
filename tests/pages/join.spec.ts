import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  JoinByLinkDocument,
  RevokeInviteLinkDocument,
  ShareInviteLinkDocument,
} from "@/features/membership/actions.generated";
import { JoinPageDocument, type JoinPageQuery } from "@/features/membership/join-page.generated";
import { NotificationsDocument } from "@/features/notifications/reads/notifications.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import {
  answerLeague,
  answerRecord,
  answerSeason,
  answerSeasonGames,
  answerTeam,
} from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { emptyConnection } from "../fixtures/mock-data/connection";
import { MADE_UP_TOKEN } from "../fixtures/mock-data/games";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { letKeycloakAnswer, signIn } from "../fixtures/sign-in";
import { expect, test } from "../fixtures/test-fixtures";

type Invitation = NonNullable<JoinPageQuery["inviteLink"]>;

const ADDRESS = `/en/join/${MADE_UP_TOKEN}`;
const GONE = "This link doesn't work any more. Ask for a new one.";

const notInYet = { viewerIsIn: false, team: null, viewerTeam: null, canBeCaptain: false };
const group: Invitation = {
  ...notInYet,
  community: { id: "group-1", kind: "GROUP", name: "Tuesday Hoops" },
  sport: "BASKETBALL",
  namesArePublic: false,
};
const league: Invitation = {
  ...notInYet,
  community: { id: "7", kind: "LEAGUE", name: "Autumn League" },
  sport: "SOCCER",
  namesArePublic: true,
};
const reds: Invitation = { ...league, team: { name: "Reds" }, canBeCaptain: true };

function answerLink(next: NextFixture, inviteLink: Invitation | null) {
  next.onFetch(
    answer(JoinPageDocument, ({ token }) => ({
      data: { inviteLink: token === MADE_UP_TOKEN ? inviteLink : null },
    })),
  );
}

function answerJoin(next: NextFixture, team: { id: string } | null, isAskedAsCaptain = false) {
  next.onFetch(
    answer(JoinByLinkDocument, (variables) => {
      expect(variables).toEqual({ token: MADE_UP_TOKEN, asCaptain: isAskedAsCaptain });
      return { data: { joinByLink: { __typename: "JoinByLinkResponse" as const, team } } };
    }),
  );
}

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const joinButton = (page: Page) => page.getByRole("button", { name: "Join", exact: true });
const captainButton = (page: Page) => page.getByRole("button", { name: "Join as captain" });

test("somebody signed out sees what it is, signs in, and comes back to the same link", async ({
  unauthenticatedPage: page,
  next,
}) => {
  letKeycloakAnswer(next);
  answerLink(next, group);
  const addresses: string[] = [];
  page.on("request", (request) => {
    const { origin, pathname, href } = new URL(request.url());
    const isItsOwnPage = origin === "http://localhost:3000" && pathname === ADDRESS;
    addresses.push(isItsOwnPage ? "" : href, request.headers().referer ?? "");
  });
  await page.goto(ADDRESS);

  await expect(heading(page, "Tuesday Hoops")).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByText("You are invited to")).toBeVisible();
  await expect(main.getByText("Basketball")).toBeVisible();
  await expect(main.getByText("You need an account. It takes a minute.")).toBeVisible();
  await expect(page).toHaveTitle("Invitation | Playground");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");

  await waitUntilLive(main.getByRole("button", { name: "Sign in to join" }));
  await signIn(page, main);

  await expect(page).toHaveURL(ADDRESS);
  await expect(joinButton(page)).toBeVisible();
  await expect(main.getByText("You need an account. It takes a minute.")).toHaveCount(0);
  expect(addresses.filter((address) => address.includes(MADE_UP_TOKEN))).toEqual([]);
});

test("Join pressed twice joins once, and the keyboard is at the name of the group", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, group);
  answerGroup(next);
  answerGroupGames(next);
  const sent: unknown[] = [];
  const pressedTwice = Promise.withResolvers<void>();
  next.onFetch(
    answer(JoinByLinkDocument, async (variables) => {
      sent.push(variables);
      await pressedTwice.promise;
      return { data: { joinByLink: { __typename: "JoinByLinkResponse" as const, team: null } } };
    }),
  );
  await page.goto(ADDRESS);
  await expect(page.getByText("Everyone can see who is in it.")).toHaveCount(0);
  const join = joinButton(page);
  await waitUntilLive(join);

  await join.press("Enter");
  await expect(join).toBeDisabled();
  await join.press("Enter");
  pressedTwice.resolve();

  await expect(page).toHaveURL("/en/group/group-1");
  await expect(heading(page, "Tuesday Hoops")).toBeFocused();
  await expect(page.getByText("No games yet")).toBeVisible();
  expect(sent).toEqual([{ token: MADE_UP_TOKEN, asCaptain: false }]);
});

test("who joins a public league learns that it is public, and comes to its page", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, league);
  answerLeague(next, { viewerMember: { id: "member-me" }, currentSeason: null, seasons: { edges: [] } });
  answerJoin(next, null);
  await page.goto(ADDRESS);
  await expect(page.getByText("Everyone can see who is in it.")).toBeVisible();
  await waitUntilLive(joinButton(page));

  await joinButton(page).press("Enter");

  await expect(page).toHaveURL("/en/league/7");
  await expect(page.getByText("The schedule is not out yet")).toBeVisible();
  await expect(heading(page, "Autumn League")).toBeFocused();
});

test("somebody who is in already goes straight on, to a group and to a league", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, { ...group, viewerIsIn: true });
  answerGroup(next);
  answerGroupGames(next);
  await page.goto(ADDRESS);
  await expect(page).toHaveURL("/en/group/group-1");
  await expect(page.getByText("No games yet")).toBeVisible();

  answerLink(next, { ...league, viewerIsIn: true });
  answerLeague(next);
  answerSeason(next);
  await page.goto(ADDRESS);
  await expect(page).toHaveURL("/en/league/7");
  await expect(heading(page, "Autumn League")).toBeVisible();
  await expect(page.getByRole("tabpanel", { name: "Games" }).getByRole("link")).not.toHaveCount(0);
});

test("a wrong link, and one that does not work for this person, say the same", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, group);
  await page.goto("/en/join/not-this-one");
  await expect(heading(page, GONE)).toBeVisible();
  const wrong = await page.getByRole("main").innerText();

  answerLink(next, null);
  await page.goto(ADDRESS);
  await expect(heading(page, GONE)).toBeVisible();

  expect(await page.getByRole("main").innerText()).toBe(wrong);
  await expect(joinButton(page)).toHaveCount(0);
});

test("a link that ends before Join is pressed says so, with the keyboard at the sentence", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, group);
  next.onFetch(
    answer(JoinByLinkDocument, () => {
      answerLink(next, null);
      return {
        data: { joinByLink: { __typename: "RefusedError" as const, reference: "reference-1" } },
      };
    }),
  );
  await page.goto(ADDRESS);
  await waitUntilLive(joinButton(page));

  await joinButton(page).press("Enter");

  await expect(heading(page, GONE)).toBeFocused();
});

test("a team's link says which team it is, also to somebody signed out", async ({
  unauthenticatedPage: page,
  next,
}) => {
  answerLink(next, reds);
  await page.goto(ADDRESS);

  await expect(heading(page, "Reds")).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByText("Autumn League", { exact: true })).toBeVisible();
  await expect(main.getByText("Everyone can see that you play for the Reds.")).toBeVisible();
  await expect(main.getByRole("button")).toHaveText(["Sign in to join"]);
});

test("the first captain comes to the page of the team, with the keyboard at its name", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, reds);
  answerJoin(next, { id: "9" }, true);
  answerTeam(next);
  answerRecord(next);
  answerSeasonGames(next);
  await page.goto(ADDRESS);
  await waitUntilLive(captainButton(page));
  await expect(page.getByRole("main").getByRole("button")).toHaveText(["Join as captain", "Join"]);

  await captainButton(page).press("Enter");

  await expect(page).toHaveURL("/en/league/7/team/9");
  await expect(heading(page, "Reds")).toBeFocused();
  await expect(page.getByText("2nd · 3 wins, 1 loss")).toBeVisible();
  await expect(page.getByRole("link", { name: /Reds Blues/ })).toBeVisible();
});

test("a team that has a captain is joined as a player", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, { ...reds, canBeCaptain: false });
  await page.goto(ADDRESS);

  await expect(joinButton(page)).toBeVisible();
  await expect(captainButton(page)).toHaveCount(0);
});

test("somebody who is on the team is told so, and can still become its captain", async ({
  authenticatedPage: page,
  next,
}) => {
  const main = page.getByRole("main");
  for (const canBeCaptain of [false, true]) {
    answerLink(next, { ...reds, viewerIsIn: true, canBeCaptain });
    await page.goto(ADDRESS);

    await expect(main.getByText("You are on this team already.")).toBeVisible();
    await expect(main.getByRole("link", { name: "Go to Autumn League" })).toHaveAttribute(
      "href",
      "/en/league/7?tab=teams",
    );
    await expect(main.getByRole("button")).toHaveText(canBeCaptain ? ["Join as captain"] : []);
  }
});

test("who came to another team meanwhile reads it in place of Join, with the keyboard at the name", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, reds);
  next.onFetch(
    answer(JoinByLinkDocument, () => {
      answerLink(next, { ...reds, viewerTeam: { name: "Blues" }, canBeCaptain: false });
      return {
        data: { joinByLink: { __typename: "RefusedError" as const, reference: "reference-1" } },
      };
    }),
  );
  await page.goto(ADDRESS);
  await waitUntilLive(joinButton(page));

  await joinButton(page).press("Enter");

  const main = page.getByRole("main");
  await expect(
    main.getByText(
      "You already play for the Blues this season. Only an organizer can put you on a second team.",
    ),
  ).toBeVisible();
  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(heading(page, "Reds")).toBeFocused();
});

test("after a Join that was refused and is still offered, the bell keeps the keyboard's place", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, reds);
  next.onFetch(
    answer(JoinByLinkDocument, () => ({
      data: { joinByLink: { __typename: "RefusedError" as const, reference: "reference-1" } },
    })),
  );
  await page.goto(ADDRESS);
  await waitUntilLive(joinButton(page));
  await joinButton(page).press("Enter");
  await expect(page.getByText("That's no longer possible.", { exact: false })).toBeVisible();
  await expect(joinButton(page)).toBeEnabled();

  next.onFetch(
    answer(NotificationsDocument, () => ({ data: { notifications: emptyConnection() } })),
  );
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await bell.press("Enter");
  const panel = page.getByText("All caught up.");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
});

test("an organizer shares the link of a group, and ends it", async ({
  authenticatedPage: page,
  next,
}) => {
  answerGroup(next, { canInvite: true });
  answerGroupGames(next);
  next.onFetch(
    answer(ShareInviteLinkDocument, (variables) => {
      expect(variables).toEqual({ in: { groupId: "group-1" } });
      return {
        data: {
          shareInviteLink: {
            __typename: "ShareInviteLinkResponse" as const,
            inviteLink: { id: "link-1" },
            token: MADE_UP_TOKEN,
          },
        },
      };
    }),
  );
  next.onFetch(
    answer(RevokeInviteLinkDocument, (variables) => {
      expect(variables).toEqual({ linkId: "link-1" });
      return { data: { revokeInviteLink: { __typename: "RevokeInviteLinkResponse" as const } } };
    }),
  );
  await page.goto("/en/group/group-1?tab=people");
  const share = page.getByRole("button", { name: "Share link" });
  await waitUntilLive(share);

  await share.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Share link" });
  const end = dialog.getByRole("button", { name: "End this link" });
  await end.press("Enter");
  const question = page.getByRole("alertdialog", { name: "End this link?" });
  await question.getByRole("button", { name: "Cancel" }).press("Enter");
  await expect(question).toHaveCount(0);
  await expect(end).toBeFocused();

  await end.press("Enter");
  await question.getByRole("button", { name: "End this link" }).press("Enter");
  await expect(question).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  await expect(share).toBeFocused();
});

test("the page of a link fits on a phone of 320 pixels, also with a long name", async ({
  unauthenticatedPage: page,
  next,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const name = "Donaudampfschifffahrtsgesellschaftskapitän ".repeat(2).trim();
  const community = { ...league.community, name };
  for (const invitation of [{ ...league, community }, { ...reds, community, viewerTeam: { name } }]) {
    answerLink(next, invitation);
    await page.goto(ADDRESS);
    await expect(heading(page, invitation.team?.name ?? name)).toBeVisible();

    expect(await scrollsSideways(page)).toBe(false);
  }
});
