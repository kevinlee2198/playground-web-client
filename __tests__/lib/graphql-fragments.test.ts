import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import {
  authorizationErrorFragment,
  errorFragment,
  gameInvitationFragment,
  gameMetadataFragment,
  gameRecordingFields,
  gameUserFragment,
  gameViewerCanFragment,
  invalidInputErrorFragment,
  notificationInlineFragments,
  participantDetailNodeFragment,
  participantNodeFragment,
  userRefFragment,
  viewerFollowingUsersFragment,
  viewerInvitationFragment,
} from "@/lib/graphql-fragments";
import { validateOperation } from "../helpers/schema-contract";

describe("error fragments", () => {
  it("validate against the CreateInviteLinkResult union", () => {
    const errors = validateOperation("mutation", {
      createInviteLink: {
        __args: { input: { owner: { leagueId: "l1" } } },
        __typename: true,
        __on: [
          { __typeName: "CreateInviteLinkResponse", __typename: true },
          errorFragment,
          authorizationErrorFragment,
          invalidInputErrorFragment,
        ],
      },
    });
    expect(errors).toEqual([]);
  });

  it("aliases __typename as authorizationErrorType", () => {
    expect(
      jsonToGraphQLQuery({
        query: { x: { __on: [authorizationErrorFragment] } },
      }),
    ).toContain("... on AuthorizationError { authorizationErrorType: __typename }");
  });
});

describe("gameViewerCanFragment", () => {
  it("selects all 22 capability flags", () => {
    expect(Object.keys(gameViewerCanFragment).sort()).toEqual(
      [
        "update", "delete", "start", "end", "cancel", "finalizeResults",
        "unfinalizeResults", "manageEditors", "invite", "enterStats",
        "enterOwnStats", "join", "leave", "addParticipants", "addMedia",
        "moderateMedia", "reportResult", "confirmResult", "disputeResult",
        "voidResult", "reschedule", "forfeit",
      ].sort(),
    );
  });

  it("validates against the schema", () => {
    expect(
      validateOperation("query", {
        game: { __args: { id: "1" }, viewerCan: gameViewerCanFragment },
      }),
    ).toEqual([]);
  });
});

describe("gameRecordingFields", () => {
  it("selects startDay, scoreRecorded and shareToken", () => {
    expect(gameRecordingFields).toEqual({
      startDay: true,
      scoreRecorded: true,
      shareToken: true,
    });
  });

  it("validates beside every field the six card selections use, under games and followingActivityFeed", () => {
    const superset = {
      id: true,
      description: true,
      startDate: true,
      ...gameRecordingFields,
      endDate: true,
      sportType: true,
      metadata: gameMetadataFragment,
      gameStatus: true,
      viewerGameRole: true,
      visibility: true,
      statEntryMode: true,
      viewerInvitation: viewerInvitationFragment,
      viewerFollowingUsers: viewerFollowingUsersFragment,
      location: {
        name: true,
        address: { city: true, state: true, country: true },
      },
      participants: {
        __args: { first: 10 },
        edges: { cursor: true, node: participantNodeFragment },
      },
    };

    expect(
      validateOperation("query", {
        games: {
          __args: { input: {}, first: 1 },
          edges: { cursor: true, distance: true, node: superset },
        },
        followingActivityFeed: {
          __args: { first: 1 },
          edges: { cursor: true, node: superset },
        },
      }),
    ).toEqual([]);
  });

  it.each([
    ["src/app/[locale]/page.tsx", 1],
    ["src/app/[locale]/games/page.tsx", 2],
    ["src/app/[locale]/feed/actions.ts", 1],
    ["src/app/[locale]/user/[username]/page.tsx", 1],
    ["src/app/[locale]/game/actions.ts", 1],
  ])("is spread into the card selections of %s, %i time(s)", (file, expected) => {
    const source = readFileSync(file, "utf8");
    expect(source.match(/\.\.\.gameRecordingFields\b/g)?.length ?? 0).toBe(expected);
  });
});

describe("gameUserFragment", () => {
  it("selects __typename and the user reference fields under ... on User", () => {
    expect(gameUserFragment).toEqual({
      __typename: true,
      __on: [{ __typeName: "User", ...userRefFragment }],
    });
  });

  it("is the roster selection of both participant fragments", () => {
    for (const f of [participantNodeFragment, participantDetailNodeFragment]) {
      expect(f.__on).toContainEqual(
        expect.objectContaining({ __typeName: "TeamInstance", roster: gameUserFragment }),
      );
    }
  });

  it.each([
    "basketballStats",
    "pickleballStats",
    "volleyballStats",
    "tennisStats",
    "footballOffensiveStats",
    "footballDefensiveStats",
    "footballSpecialTeamsStats",
    "baseballBattingStats",
    "baseballPitchingStats",
    "baseballFieldingStats",
  ])("validates as the user of a %s row", (root) => {
    expect(
      validateOperation("query", {
        [root]: {
          __args: { input: { gameIds: ["1"] }, first: 1 },
          edges: { node: { id: true, user: gameUserFragment } },
        },
      }),
    ).toEqual([]);
  });

  it("is the stats user selection of all ten game page queries", () => {
    const source = readFileSync("src/app/[locale]/game/[id]/page.tsx", "utf8");
    expect(source.match(/user: gameUserFragment\b/g)?.length).toBe(10);
    expect(source).not.toContain("userRefFragment");
    expect(source).not.toMatch(/user: \{/);
  });
});

describe("notificationInlineFragments", () => {
  it("selects game unaliased on every notification that has one", () => {
    const document = jsonToGraphQLQuery({
      query: { x: { __on: notificationInlineFragments } },
    });
    expect(document).toContain(
      "... on GameStartedNotification { game { id sportType } }",
    );
    expect(document).toContain(
      "... on AddedToGameNotification { game { id sportType startDate startDay } addedBy { id username displayName } }",
    );
    expect(document).toContain(
      "... on GameInvitationReceivedNotification { inviter { id username displayName } game { id sportType } invitation { id } }",
    );
    expect(document).not.toMatch(/\w+: game\b/);
  });

  it("validates against the schema", () => {
    expect(
      validateOperation("query", {
        notifications: {
          __args: { first: 1 },
          edges: { node: { __typename: true, __on: notificationInlineFragments } },
        },
      }),
    ).toEqual([]);
  });
});

describe("gameInvitationFragment", () => {
  it("selects the invitee through ... on User and keeps the inviter's fields", () => {
    expect(gameInvitationFragment).toEqual({
      id: true,
      inviter: { id: true, username: true, displayName: true },
      invitee: {
        __typename: true,
        __on: [{ __typeName: "User", id: true, username: true, displayName: true }],
      },
      status: true,
      acceptedDate: true,
      createdDate: true,
    });
  });

  it("validates under game.invitations", () => {
    expect(
      validateOperation("query", {
        game: {
          __args: { id: "1" },
          invitations: {
            __args: { first: 1 },
            edges: { cursor: true, node: gameInvitationFragment },
            pageInfo: { hasNextPage: true, endCursor: true },
          },
        },
      }),
    ).toEqual([]);
  });
});

describe("viewerInvitationFragment", () => {
  it("keeps the inviter to id and displayName and validates under game", () => {
    expect(viewerInvitationFragment).toEqual({
      id: true,
      status: true,
      inviter: { id: true, displayName: true },
    });
    expect(
      validateOperation("query", {
        game: { __args: { id: "1" }, viewerInvitation: viewerInvitationFragment },
      }),
    ).toEqual([]);
  });
});
