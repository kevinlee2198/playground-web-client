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

export function mockApproveFollowRequestResponse() {
  return {
    data: {
      approveFollowRequest: {
        __typename: "ApproveFollowRequestResponse",
        follow: { id: "follow-1" },
      },
    },
  };
}

export function mockDeclineFollowRequestResponse() {
  return {
    data: {
      declineFollowRequest: {
        __typename: "DeclineFollowRequestResponse",
        id: "follow-req-1",
      },
    },
  };
}
