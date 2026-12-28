import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  ProfilePageDocument,
  type ProfilePageQuery,
} from "@/app/[locale]/user/[username]/profile-page.generated";
import type { GraphQLResult } from "@/lib/graphql/request";
import { answer } from "./graphql-mock";
import { mockOwnProfile, mockProfile } from "./mock-data/user";

export function answerProfile(next: NextFixture, overrides?: Parameters<typeof mockProfile>[0]) {
  next.onFetch(answer(ProfilePageDocument, () => ({ data: { user: mockProfile(overrides) } })));
}

export function answerOwnProfile(
  next: NextFixture,
  overrides?: Parameters<typeof mockOwnProfile>[0],
) {
  next.onFetch(answer(ProfilePageDocument, () => ({ data: { user: mockOwnProfile(overrides) } })));
}

export function noProfile(
  classification: "NOT_FOUND" | "INTERNAL_ERROR",
): GraphQLResult<ProfilePageQuery> {
  return {
    data: { user: null },
    errors: [
      { message: "No user", locations: [], path: ["user"], extensions: { classification } },
    ],
  };
}
