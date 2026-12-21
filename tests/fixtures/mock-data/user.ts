import { TEST_USER } from "../auth.fixture";
import { OTHER_USER_ID, TEST_BACKEND_USER_ID } from "../test-ids";

export function mockUserResponse(overrides?: Record<string, unknown>) {
  return {
    data: {
      user: {
        id: OTHER_USER_ID,
        username: "otheruser",
        firstName: "Other",
        lastName: "User",
        displayName: "Other User",
        biography: "Another user",
        profileVisibility: "PUBLIC",
        profilePicture: null,
        followerCount: 0,
        followingCount: 0,
        viewerFollowsUser: null,
        userFollowsViewer: null,
        viewerSentFollowRequest: null,
        gameHistoryVisible: true,
        ...overrides,
      },
    },
  };
}

export function mockUserNotFoundResponse() {
  return { data: { user: null } };
}

export function mockOwnUserResponse() {
  return mockUserResponse({
    id: TEST_BACKEND_USER_ID,
    username: TEST_USER.username,
    firstName: "Test",
    lastName: "User",
    displayName: TEST_USER.name,
    biography: "A test user biography",
  });
}
