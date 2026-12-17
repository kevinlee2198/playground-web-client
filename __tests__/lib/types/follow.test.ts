import { describe, it, expect } from "vitest";
import { canSeeFullProfile, isMutualFollow } from "@/lib/types/follow";

describe("isMutualFollow", () => {
  it("returns true when both follow each other", () => {
    expect(isMutualFollow({ viewerFollowsUser: true, userFollowsViewer: true, viewerSentFollowRequest: null })).toBe(true);
  });
  it("returns false when only viewer follows", () => {
    expect(isMutualFollow({ viewerFollowsUser: true, userFollowsViewer: false, viewerSentFollowRequest: null })).toBe(false);
  });
  it("returns false when only user follows viewer", () => {
    expect(isMutualFollow({ viewerFollowsUser: false, userFollowsViewer: true, viewerSentFollowRequest: null })).toBe(false);
  });
  it("returns false when neither follows", () => {
    expect(isMutualFollow({ viewerFollowsUser: false, userFollowsViewer: false, viewerSentFollowRequest: null })).toBe(false);
  });
});

describe("canSeeFullProfile", () => {
  it.each`
    viewer                                         | isOwnProfile | profileVisibility | viewerFollowsUser | expected
    ${"the owner, on a private profile"}           | ${true}      | ${"PRIVATE"}      | ${null}           | ${true}
    ${"the owner, on a public profile"}            | ${true}      | ${"PUBLIC"}       | ${null}           | ${true}
    ${"signed out, on a public profile"}           | ${false}     | ${"PUBLIC"}       | ${null}           | ${true}
    ${"signed out, on a private profile"}          | ${false}     | ${"PRIVATE"}      | ${null}           | ${false}
    ${"a follower, on a private profile"}          | ${false}     | ${"PRIVATE"}      | ${true}           | ${true}
    ${"not a follower, on a private profile"}      | ${false}     | ${"PRIVATE"}      | ${false}          | ${false}
    ${"not a follower, on a public profile"}       | ${false}     | ${"PUBLIC"}       | ${false}          | ${true}
    ${"not a follower, with no preferences saved"} | ${false}     | ${"PUBLIC"}       | ${false}          | ${true}
  `(
    "is $expected for $viewer",
    ({ isOwnProfile, profileVisibility, viewerFollowsUser, expected }) => {
      expect(
        canSeeFullProfile({ profileVisibility, viewerFollowsUser }, isOwnProfile),
      ).toBe(expected);
    },
  );
});
