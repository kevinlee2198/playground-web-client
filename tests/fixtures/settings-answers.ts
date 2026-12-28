import type { NextFixture } from "next/experimental/testmode/playwright";
import { BlockedUsersDocument } from "@/features/people/reads/blocked-users.generated";
import { FollowRequestsDocument } from "@/features/people/reads/follow-requests.generated";
import { UserPreferencesDocument } from "@/features/settings/settings.generated";
import { answer } from "./graphql-mock";
import { mockBlockedUsersResponse } from "./mock-data/blocked-users";
import { mockFollowRequestsResponse } from "./mock-data/follow-requests";
import { mockPreferencesResponse } from "./mock-data/preferences";

export function answerPreferences(next: NextFixture) {
  next.onFetch(answer(UserPreferencesDocument, () => mockPreferencesResponse()));
}

type BlockedUsers = Parameters<typeof mockBlockedUsersResponse>[0];

export function answerBlockedUsers(next: NextFixture, blockedUsers: BlockedUsers = []) {
  next.onFetch(answer(BlockedUsersDocument, () => mockBlockedUsersResponse(blockedUsers)));
}

export function answerPrivacyLists(next: NextFixture, blockedUsers?: BlockedUsers) {
  answerBlockedUsers(next, blockedUsers);
  next.onFetch(answer(FollowRequestsDocument, () => mockFollowRequestsResponse()));
}

export function answerPrivacyPage(next: NextFixture, blockedUsers?: BlockedUsers) {
  answerPreferences(next);
  answerPrivacyLists(next, blockedUsers);
}
