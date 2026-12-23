import { describe, expect, it } from "vitest";
import { jsonToGraphQLQuery } from "json-to-graphql-query";
import {
  authorizationErrorFragment,
  errorFragment,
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
