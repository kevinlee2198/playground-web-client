import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  JoinByLinkDocument,
  RevokeInviteLinkDocument,
  ShareInviteLinkDocument,
} from "@/features/membership/actions.generated";
import {
  AlreadyInDocument,
  JoinPageDocument,
  type JoinPageQuery,
} from "@/features/membership/join-page.generated";
import { answer } from "../fixtures/graphql-mock";
import { answerGroup, answerGroupGames } from "../fixtures/group-answers";
import { answerLeague, answerSeason } from "../fixtures/league-answers";
import { waitUntilLive } from "../fixtures/live-control";
import { MADE_UP_TOKEN } from "../fixtures/mock-data/games";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { letKeycloakAnswer, signIn } from "../fixtures/sign-in";
import { expect, test } from "../fixtures/test-fixtures";

type Invitation = NonNullable<JoinPageQuery["inviteLink"]>;

const ADDRESS = `/en/join/${MADE_UP_TOKEN}`;
const GONE = "This link doesn't work any more. Ask for a new one.";

const group: Invitation = {
  community: { id: "group-1", kind: "GROUP", name: "Tuesday Hoops" },
  sport: "BASKETBALL",
  namesArePublic: false,
};
const league: Invitation = {
  community: { id: "7", kind: "LEAGUE", name: "Autumn League" },
  sport: "SOCCER",
  namesArePublic: true,
};

function answerLink(next: NextFixture, inviteLink: Invitation | null) {
  next.onFetch(
    answer(JoinPageDocument, ({ token }) => ({
      data: { inviteLink: token === MADE_UP_TOKEN ? inviteLink : null },
    })),
  );
}

function answerMembership(next: NextFixture, { community }: Invitation, isIn: boolean) {
  const mine = isIn ? { viewerMember: { id: "member-me" } } : null;
  next.onFetch(
    answer(AlreadyInDocument, (variables) => {
      const isGroup = community.kind === "GROUP";
      expect(variables).toEqual({ id: community.id, isGroup });
      return { data: isGroup ? { group: mine } : { league: mine ?? { viewerMember: null } } };
    }),
  );
}

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const joinButton = (page: Page) => page.getByRole("button", { name: "Join", exact: true });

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

  answerMembership(next, group, false);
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
  answerMembership(next, group, false);
  answerGroup(next);
  answerGroupGames(next);
  const sent: unknown[] = [];
  const pressedTwice = Promise.withResolvers<void>();
  next.onFetch(
    answer(JoinByLinkDocument, async (variables) => {
      sent.push(variables);
      await pressedTwice.promise;
      return { data: { joinByLink: { __typename: "JoinByLinkResponse" as const } } };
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
  expect(sent).toEqual([{ token: MADE_UP_TOKEN }]);
});

test("who joins a public league learns that it is public, and comes to its page", async ({
  authenticatedPage: page,
  next,
}) => {
  answerLink(next, league);
  answerMembership(next, league, false);
  answerLeague(next, { viewerMember: { id: "member-me" }, currentSeason: null, seasons: { edges: [] } });
  next.onFetch(
    answer(JoinByLinkDocument, () => ({
      data: { joinByLink: { __typename: "JoinByLinkResponse" as const } },
    })),
  );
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
  answerLink(next, group);
  answerMembership(next, group, true);
  answerGroup(next);
  answerGroupGames(next);
  await page.goto(ADDRESS);
  await expect(page).toHaveURL("/en/group/group-1");
  await expect(page.getByText("No games yet")).toBeVisible();

  answerLink(next, league);
  answerMembership(next, league, true);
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
  answerMembership(next, group, false);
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
  answerLink(next, { ...league, community: { ...league.community, name } });
  await page.goto(ADDRESS);
  await expect(heading(page, name)).toBeVisible();

  expect(await scrollsSideways(page)).toBe(false);
});
