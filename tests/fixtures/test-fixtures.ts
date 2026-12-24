/* eslint-disable react-hooks/rules-of-hooks */
import { test as base, expect } from "next/experimental/testmode/playwright";
import type { Page } from "@playwright/test";
import { CurrentUserDocument } from "@/app/api/read/current-user/current-user.generated";
import { NotificationsDocument } from "@/app/api/read/notifications/notifications.generated";
import { setAuthCookies } from "./auth.fixture";
import { defaultFetchHandler } from "./graphql-handlers";
import { answer, answerGraphQL, trackAnswers } from "./graphql-mock";
import { emptyConnection } from "./mock-data/connection";
import { mockCurrentUser, mockMeResponse } from "./mock-data/me";

type TestFixtures = {
  defaultBackend: void;
  authenticatedPage: Page;
  unauthenticatedPage: Page;
};

export const test = base.extend<TestFixtures>({
  next: async ({ next }, use, testInfo) => {
    const answers = trackAnswers();
    next.onFetch(defaultFetchHandler);
    next.onFetch(answers.refuseUnanswered);
    next.onFetch(answer(CurrentUserDocument, () => ({ data: { me: mockCurrentUser() } })));
    next.onFetch(answer(NotificationsDocument, () => ({ data: { notifications: emptyConnection() } })));

    await use({
      onFetch(handler) {
        answers.track(handler);
        next.onFetch(handler);
      },
    });

    const problems = answers.problems({ ignoreUnused: testInfo.errors.length > 0 });
    if (problems.length > 0) throw new Error(problems.join("\n"));
  },

  defaultBackend: [
    async ({ next: _next }, use) => {
      await use();
    },
    { auto: true },
  ],

  authenticatedPage: async ({ page, context }, use) => {
    await setAuthCookies(context);
    await use(page);
  },

  unauthenticatedPage: async ({ page }, use) => {
    await use(page);
  },
});

export function withMeGuard(responseFactory: () => unknown) {
  return answerGraphQL(({ query }) =>
    /\bme\s*\{/.test(query) ? mockMeResponse() : responseFactory(),
  );
}

export function withMeGuardMap(responseMap: Record<string, unknown>) {
  return answerGraphQL(({ field }) => {
    if (field === "me") return mockMeResponse();
    if (field && field in responseMap) return responseMap[field];
    return { data: {} };
  });
}

export { expect };
