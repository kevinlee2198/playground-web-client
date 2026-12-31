/* eslint-disable react-hooks/rules-of-hooks */
import { test as base, expect } from "next/experimental/testmode/playwright";
import type { Page } from "@playwright/test";
import { MyAccountDocument } from "@/components/auth/my-account.generated";
import { CurrentUserDocument } from "@/components/auth/reads/current-user.generated";
import { setAuthCookies } from "./auth.fixture";
import { DecidesReportsDocument } from "@/features/report/reads/decides-reports.generated";
import { AccountState } from "@/graphql/enums.generated";
import { answer, trackAnswers } from "./graphql-mock";
import { mockCurrentUser } from "./mock-data/me";

type TestFixtures = {
  defaultBackend: void;
  authenticatedPage: Page;
  unauthenticatedPage: Page;
};

export const test = base.extend<TestFixtures>({
  next: async ({ next }, use, testInfo) => {
    const answers = trackAnswers();
    next.onFetch(() => "continue");
    next.onFetch(({ url }) =>
      new URL(url).hostname === "ipinfo.io" ? new Response(null, { status: 404 }) : undefined,
    );
    next.onFetch(answers.refuseUnanswered);
    next.onFetch(
      answer(MyAccountDocument, () => ({ data: { myAccount: { state: AccountState.ACTIVE } } })),
    );
    next.onFetch(answer(CurrentUserDocument, () => ({ data: { me: mockCurrentUser() } })));
    next.onFetch(answer(DecidesReportsDocument, () => ({ data: { me: { decidesReports: false } } })));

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

export { expect };
