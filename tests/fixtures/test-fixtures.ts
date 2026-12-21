/* eslint-disable react-hooks/rules-of-hooks */
import { test as base, expect } from "next/experimental/testmode/playwright";
import type { Page } from "@playwright/test";
import { setAuthCookies } from "./auth.fixture";
import { defaultFetchHandler } from "./graphql-handlers";
import { answerGraphQL } from "./graphql-mock";
import { mockMeResponse } from "./mock-data/me";

type TestFixtures = {
  defaultBackend: void;
  authenticatedPage: Page;
  unauthenticatedPage: Page;
};

export const test = base.extend<TestFixtures>({
  defaultBackend: [
    async ({ next }, use) => {
      next.onFetch(defaultFetchHandler);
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
