import type { ProfilePageQuery } from "@/app/[locale]/user/[username]/profile-page.generated";
import { TEST_USER } from "../auth.fixture";
import { OTHER_USER_ID, TEST_BACKEND_USER_ID } from "../test-ids";

type Profile = NonNullable<ProfilePageQuery["user"]>;

export function mockProfile(overrides?: Partial<Profile>): Profile {
  return {
    id: OTHER_USER_ID,
    username: "otheruser",
    firstName: "Other",
    lastName: "User",
    displayName: "Other User",
    biography: "Another user",
    profilePicture: null,
    followerCount: 0,
    followingCount: 0,
    viewerFollowsUser: null,
    userFollowsViewer: null,
    viewerSentFollowRequest: null,
    profileVisible: true,
    gameHistoryVisible: true,
    canUpdate: false,
    canSendMessage: false,
    ...overrides,
  };
}

export function mockOwnProfile(overrides?: Partial<Profile>): Profile {
  return mockProfile({
    id: TEST_BACKEND_USER_ID,
    username: TEST_USER.username,
    firstName: "Test",
    lastName: "User",
    displayName: TEST_USER.name,
    biography: "A test user biography",
    canUpdate: true,
    ...overrides,
  });
}
