import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { NotificationsDocument } from "@/features/notifications/reads/notifications.generated";
import { ReadNotificationsDocument } from "@/features/notifications/actions.generated";
import { DecidesReportsDocument } from "@/features/report/reads/decides-reports.generated";
import { ReportDecisionsDocument } from "@/features/report/reads/report-decisions.generated";
import { ReportedFileDocument } from "@/features/report/reads/reported-file.generated";
import { DecideReportDocument } from "@/features/report/staff/actions.generated";
import { ReportCaseDocument } from "@/features/report/staff/report-case.generated";
import { WaitingReportCasesDocument } from "@/features/report/staff/waiting-cases.generated";
import { accountMenu } from "../fixtures/app-bar";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { buildConnection } from "../fixtures/mock-data/connection";
import { mockDecision, mockReportCase, mockWaitingCase } from "../fixtures/mock-data/reports";
import { scrollsSideways } from "../fixtures/scrolls-sideways";
import { expect, test } from "../fixtures/test-fixtures";

const FILE_URL = "https://files.example/held.png";
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const HIDDEN = {
  data: null,
  errors: [{ message: "", locations: [], path: [], extensions: { classification: "NOT_FOUND" } }],
};

function answerRole(next: NextFixture, decidesReports: boolean) {
  next.onFetch(answer(DecidesReportsDocument, () => ({ data: { me: { decidesReports } } })));
}

function answerStaff(next: NextFixture) {
  let isDecided = false;
  const decided: object[] = [];
  answerRole(next, true);
  next.onFetch(
    answer(WaitingReportCasesDocument, () => ({
      data: { waitingReportCases: isDecided ? [] : [mockWaitingCase()] },
    })),
  );
  next.onFetch(
    answer(ReportDecisionsDocument, () => ({
      data: { reportDecisions: buildConnection(isDecided ? [mockDecision()] : []) },
    })),
  );
  next.onFetch(
    answer(ReportCaseDocument, ({ id }) => {
      expect(id).toBe("case-1");
      return {
        data: {
          reportCase: mockReportCase(
            isDecided ? { waiting: null, actions: [mockDecision()] } : undefined,
          ),
        },
      };
    }),
  );
  next.onFetch(
    answer(
      DecideReportDocument,
      ({ input }) => {
        decided.push(input);
        isDecided = true;
        return { data: { decideReport: { __typename: "DecideReportResponse" as const } } };
      },
      { optional: true },
    ),
  );
  return decided;
}

test("somebody who decides reports finds a case, looks at its picture and dismisses it", async ({
  authenticatedPage: page,
  next,
}) => {
  const decided = answerStaff(next);
  let filesAsked = 0;
  next.onFetch(
    answer(ReportedFileDocument, () => {
      filesAsked += 1;
      return { data: { reportCase: { copies: [{ number: 1, file: { url: FILE_URL } }] } } };
    }),
  );
  await page.route(FILE_URL, (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));

  await page.goto("/en/resource/about");
  await waitUntilLive(accountMenu(page));
  await accountMenu(page).click();
  await page.getByRole("menuitem", { name: "Reports" }).click();
  await expect(page).toHaveTitle("Reports | Playground");
  await page.getByRole("link", { name: /^Message Urgent 2 reports since/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Message" })).toBeVisible();
  await expect(page.getByText("I know where you live")).toBeVisible();
  expect(filesAsked).toBe(0);
  await page.getByRole("button", { name: "Show the picture" }).click();
  await expect(page.getByRole("img", { name: "The reported picture" })).toBeVisible();
  expect(filesAsked).toBe(1);

  await page.getByRole("button", { name: "Dismiss" }).press("Enter");
  const question = page.getByRole("alertdialog", { name: "Dismiss these reports?" });
  await question.getByRole("button", { name: "Dismiss" }).press("Enter");
  await expect(page.getByText("Dismissed by Sam Staff")).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Dismiss" })).toHaveCount(0);
  await expect(page.locator("#report-case")).toBeFocused();
  expect(decided).toEqual([{ caseId: "case-1", lastReportNumber: 2, decision: "DISMISS" }]);

  await page.getByRole("main").getByRole("link", { name: "Reports" }).click();
  await expect(page.getByText("Nothing is waiting.")).toBeVisible();
  await page.getByRole("tab", { name: "Decided" }).click();
  await expect(page.getByRole("link", { name: /^Message Dismissed by Sam Staff/ })).toBeVisible();
});

test.describe("on a phone-sized screen", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("the list, a case and the procedure fit", async ({ authenticatedPage: page, next }) => {
    answerStaff(next);

    await page.goto("/en/reports");
    await expect(page.getByRole("link", { name: /^Message Urgent/ })).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);

    await page.goto("/en/reports/case-1");
    await expect(page.getByRole("button", { name: "Dismiss" })).toBeVisible();
    expect(await scrollsSideways(page)).toBe(false);

    const procedure = page.getByRole("link", { name: "Procedure for urgent reports" });
    const list = page.getByRole("main").getByRole("link", { name: "Reports", exact: true });
    for (const link of [list, procedure]) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(36);
    }

    await procedure.click();
    await expect(page.getByText("Not written yet.")).toBeVisible();
    await expect(page).toHaveTitle("Procedure | Playground");
  });
});

async function expectUnknownAddress(page: Page, address: string) {
  const response = await page.goto(address);

  expect(response?.status()).toBe(404);
  expect(await response?.text()).toContain("<title>Page not found | Playground</title>");
  const main = page.getByRole("main");
  await expect(main.getByText("Page not found")).toBeVisible();
  expect(await main.innerText()).toBe("404\n\nPage not found\n\nReturn Home");
  await expect(page).toHaveTitle("Page not found | Playground");
}

const ADDRESSES = ["/en/nowhere", "/en/reports", "/en/reports/case-1", "/en/reports/procedure"];

test("somebody without the role finds no page and no entry in the menu", async ({
  authenticatedPage: page,
  next,
}) => {
  answerRole(next, false);
  next.onFetch(answer(WaitingReportCasesDocument, () => HIDDEN));
  next.onFetch(answer(ReportDecisionsDocument, () => HIDDEN));
  next.onFetch(answer(ReportCaseDocument, () => HIDDEN));

  for (const address of ADDRESSES) await expectUnknownAddress(page, address);

  const role = page.waitForResponse(/\/api\/read\/decides-reports/);
  await page.goto("/en/resource/about");
  await (await role).finished();
  await waitUntilLive(accountMenu(page));
  await accountMenu(page).click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Reports" })).toHaveCount(0);
});

test("a visitor finds no page either", async ({ unauthenticatedPage: page }) => {
  for (const address of ADDRESSES) await expectUnknownAddress(page, address);
});

test("a list that couldn't load says so, and Try again reads it", async ({
  authenticatedPage: page,
  next,
}) => {
  let isDown = true;
  next.onFetch(
    answer(ReportDecisionsDocument, () => ({ data: { reportDecisions: buildConnection([]) } })),
  );
  next.onFetch(
    answer(WaitingReportCasesDocument, () =>
      isDown
        ? new Response(null, { status: 500 })
        : { data: { waitingReportCases: [mockWaitingCase()] } },
    ),
  );
  await page.goto("/en/reports");
  await expect(page.getByRole("heading", { name: "This page couldn't load." })).toBeVisible();

  isDown = false;
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(page.getByRole("link", { name: /^Message Urgent/ })).toBeVisible();
});

test("decisions that couldn't load say so in their own view, and Try again reads them", async ({
  authenticatedPage: page,
  next,
}) => {
  let isDown = true;
  next.onFetch(answer(WaitingReportCasesDocument, () => ({ data: { waitingReportCases: [] } })));
  next.onFetch(
    answer(ReportDecisionsDocument, () =>
      isDown
        ? new Response(null, { status: 500 })
        : { data: { reportDecisions: buildConnection([mockDecision()]) } },
    ),
  );
  await page.goto("/en/reports?view=decided");
  const view = page.getByRole("tabpanel", { name: "Decided" });
  await expect(view.getByText("Something went wrong")).toBeVisible();

  isDown = false;
  await view.getByRole("button", { name: "Try again" }).click();

  await expect(view.getByRole("link", { name: /^Message Dismissed by Sam Staff/ })).toBeVisible();
});

test("a case that couldn't load says so, and Try again reads it", async ({
  authenticatedPage: page,
  next,
}) => {
  let isDown = true;
  next.onFetch(
    answer(ReportCaseDocument, () =>
      isDown ? new Response(null, { status: 500 }) : { data: { reportCase: mockReportCase() } },
    ),
  );
  await page.goto("/en/reports/case-1");
  await expect(page.getByRole("heading", { name: "This page couldn't load." })).toBeVisible();

  isDown = false;
  await page.getByRole("button", { name: "Try again" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Message" })).toBeVisible();
});

test("the reporter reads in the bell what became of the report", async ({
  authenticatedPage: page,
  next,
}) => {
  next.onFetch(
    answer(NotificationsDocument, () => ({
      data: {
        notifications: buildConnection([
          {
            __typename: "ReportDecidedNotification" as const,
            id: "notif-report",
            isRead: true,
            createdDate: "2026-12-29T09:00:00Z",
            actionTaken: false,
          },
        ]),
      },
    })),
  );
  next.onFetch(
    answer(
      ReadNotificationsDocument,
      () => ({ data: { readNotifications: { __typename: "ReadNotificationsResponse" as const } } }),
      { optional: true },
    ),
  );
  await page.goto("/en/resource/about");
  await page.getByRole("button", { name: "Notifications" }).click();

  const panel = page.getByRole("dialog");
  await expect(panel.getByText("We looked at your report and took no action.")).toBeVisible();
  await expect(panel.getByRole("link")).toHaveCount(0);
});
