import type { BlockedUsersQuery } from "@/app/api/read/blocked-users/blocked-users.generated";
import { BLOCKED_USER_ID } from "../test-ids";
import { buildConnection } from "./connection";

type BlockedUser = BlockedUsersQuery["blockedUsers"]["edges"][number]["node"];

export function mockBlockedUser(overrides?: Partial<BlockedUser>): BlockedUser {
  return {
    id: BLOCKED_USER_ID,
    displayName: "Blocked User",
    ...overrides,
  };
}

export function mockBlockedUsersResponse(users: BlockedUser[] = []) {
  return { data: { blockedUsers: buildConnection(users) } };
}
