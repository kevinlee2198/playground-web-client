import type { NextFixture } from "next/experimental/testmode/playwright";
import { FollowRequestsDocument } from "@/app/[locale]/settings/follow-requests/follow-requests.generated";
import {
  BlockedUsersDocument,
  UserPreferencesDocument,
} from "@/app/[locale]/settings/settings.generated";
import { answer } from "./graphql-mock";
import { mockBlockedUsersResponse } from "./mock-data/blocked-users";
import { mockFollowRequestsResponse } from "./mock-data/follow-requests";
import { mockPreferencesResponse } from "./mock-data/preferences";

export function answerPreferences(next: NextFixture) {
  next.onFetch(answer(UserPreferencesDocument, () => mockPreferencesResponse()));
}

export function answerPrivacyLists(
  next: NextFixture,
  blockedUsers: Parameters<typeof mockBlockedUsersResponse>[0] = [],
) {
  next.onFetch(
    answer(BlockedUsersDocument, () => mockBlockedUsersResponse(blockedUsers)),
  );
  next.onFetch(
    answer(FollowRequestsDocument, () => mockFollowRequestsResponse(), {
      optional: true,
    }),
  );
}

export function answerPrivacyPage(
  next: NextFixture,
  blockedUsers?: Parameters<typeof mockBlockedUsersResponse>[0],
) {
  answerPreferences(next);
  answerPrivacyLists(next, blockedUsers);
}
