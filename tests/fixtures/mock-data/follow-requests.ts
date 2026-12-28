import type { NotificationEntry_FollowRequestReceivedNotification_Fragment as FollowRequestNotification } from "@/components/notification/notification-item.generated";
import type { FollowRequestItemFragment } from "@/components/profile/follow-requests-list.generated";
import { FOLLOW_REQUESTER_USER_ID } from "../test-ids";
import { buildConnection } from "./connection";

export function mockFollowRequest(
  overrides?: Partial<FollowRequestItemFragment>,
): FollowRequestItemFragment {
  return {
    id: "follow-req-1",
    requester: {
      id: FOLLOW_REQUESTER_USER_ID,
      username: "requesteruser",
      displayName: "Requester User",
      profilePicture: null,
    },
    ...overrides,
  };
}

export function mockFollowRequestsResponse(requests: FollowRequestItemFragment[] = []) {
  return { data: { followRequests: buildConnection(requests) } };
}

export function mockFollowRequestNotification(): FollowRequestNotification {
  return {
    __typename: "FollowRequestReceivedNotification",
    id: "notif-request",
    isRead: true,
    createdDate: "2026-12-26T09:00:00.123456Z",
    requester: { username: "alice", displayName: "Alice" },
    followRequest: { id: "request-alice" },
  };
}
