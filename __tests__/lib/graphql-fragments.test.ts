import { describe, expect, it } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import {
  authorizationErrorFragment,
  errorFragment,
  gameInvitationFragment,
  invalidInputErrorFragment,
  notificationInlineFragments,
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
