import type { CurrentUserQuery } from "@/app/api/read/current-user/current-user.generated";
import { TEST_USER } from "../auth.fixture";

export function mockCurrentUser(
  overrides?: Partial<CurrentUserQuery["me"]>,
): CurrentUserQuery["me"] {
  return {
    username: TEST_USER.username,
    firstName: "Test",
    lastName: "User",
    email: TEST_USER.email,
    ...overrides,
  };
}
