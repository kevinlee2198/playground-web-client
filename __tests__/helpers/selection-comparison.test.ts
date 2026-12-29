import { expect, it } from "vitest";
import { compareSelections } from "./selection-comparison";

it("finds nothing lost or added when inline selections move to fragments and a literal argument becomes a variable", () => {
  const { same, lost, added, nowVariable } = compareSelections(
    '{ user(input: { username: "jo" }) { profilePicture { __typename ... on ImageResource { thumbnailUrl } } id } }',
    `query User($input: UserInput!) { user(input: $input) { ...Ref } }
     fragment Ref on User { id profilePicture { __typename ...Thumbnail } }
     fragment Thumbnail on ImageResource { thumbnailUrl }`,
  );

  expect({ lost, added, nowVariable }).toEqual({
    lost: [],
    added: [],
    nowVariable: ['/Query.user(input): { username: "jo" } -> $input'],
  });
  expect(same.toSorted()).toEqual([
    "/Query.user/User.id",
    "/Query.user/User.profilePicture/ImageResource.__typename",
    "/Query.user/User.profilePicture/ImageResource.thumbnailUrl",
    "/Query.user/User.profilePicture/VideoResource.__typename",
  ]);
});

it("names each field that was lost or added, for the type it was selected on", () => {
  expect(
    compareSelections(
      "{ me { id preferences { profileVisibility } } }",
      "query Me { me { userId: id preferences { profileVisibility showGameHistory } } }",
    ),
  ).toEqual({
    same: ["/Query.me/CurrentUser.preferences/UserPreferences.profileVisibility"],
    lost: ["/Query.me/CurrentUser.id"],
    added: [
      "/Query.me/CurrentUser.userId:id",
      "/Query.me/CurrentUser.preferences/UserPreferences.showGameHistory",
    ],
    nowVariable: [],
  });
});

it("names an argument whose literal changed, without touching the fields below it", () => {
  const { lost, added, nowVariable } = compareSelections(
    "{ followRequests(direction: INCOMING, first: 20) { edges { cursor } } }",
    "{ followRequests(direction: OUTGOING, first: 20) { edges { cursor } } }",
  );

  expect({ lost, added, nowVariable }).toEqual({
    lost: ["/Query.followRequests(direction: INCOMING)"],
    added: ["/Query.followRequests(direction: OUTGOING)"],
    nowVariable: [],
  });
});

it("keeps an argument that is gone or new apart from the ones that became variables", () => {
  const { same, lost, added, nowVariable } = compareSelections(
    "{ followRequests(direction: INCOMING, first: 20) { edges { cursor } } }",
    "query Requests($first: Int!, $after: String) { followRequests(first: $first, after: $after) { edges { cursor } } }",
  );

  expect({ same, lost, added, nowVariable }).toEqual({
    same: ["/Query.followRequests/FollowRequestConnection.edges/FollowRequestEdge.cursor"],
    lost: ["/Query.followRequests(direction: INCOMING)"],
    added: ["/Query.followRequests(after: $after)"],
    nowVariable: ["/Query.followRequests(first): 20 -> $first"],
  });
});

it("counts an object that now contains a variable as the same argument", () => {
  const { lost, added, nowVariable } = compareSelections(
    '{ user(input: { username: "jo" }) { id } }',
    "query User($username: String!) { user(input: { username: $username }) { id } }",
  );

  expect({ lost, added, nowVariable }).toEqual({
    lost: [],
    added: [],
    nowVariable: [
      '/Query.user(input): { username: "jo" } -> { username: $username }',
    ],
  });
});
