import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import {
  authorizationErrorFragment,
  errorFragment,
  gameMetadataFragment,
  gameRecordingFields,
  gameViewerCanFragment,
  invalidInputErrorFragment,
  notificationInlineFragments,
  participantNodeFragment,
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

describe("notificationInlineFragments", () => {
  it("selects AddedToGameNotification with its nullable game aliased apart from the non-null ones", () => {
    expect(
      jsonToGraphQLQuery({
        query: { x: { __on: notificationInlineFragments } },
      }),
    ).toContain(
      "... on AddedToGameNotification { addedToGame: game { id sportType startDate startDay } addedBy { id username displayName } }",
    );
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
