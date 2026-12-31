import type { DecisionRowFragment } from "@/features/report/staff/decided-cases.generated";
import type { StaffReportCaseFragment } from "@/features/report/staff/report-case.generated";
import type { ReportedPersonFragment } from "@/features/report/staff/reported-person.generated";
import type { WaitingCaseFragment } from "@/features/report/staff/waiting-cases.generated";
import { ReportDecision, ReportKind, ReportPart, ReportReason } from "@/graphql/enums.generated";

export function mockReportedPerson(
  overrides?: Partial<ReportedPersonFragment>,
): ReportedPersonFragment {
  return {
    username: "ben",
    firstName: "Ben",
    lastName: "Stone",
    displayName: "Big Ben",
    ...overrides,
  };
}

export const REPORTER = mockReportedPerson({
  username: "ada",
  firstName: "Ada",
  lastName: "Reed",
  displayName: null,
});

export function mockWaitingCase(overrides?: Partial<WaitingCaseFragment>): WaitingCaseFragment {
  return {
    id: "case-1",
    kind: ReportKind.CHAT_MESSAGE,
    waiting: { urgent: true, count: 2, since: "2026-12-29T15:00:00Z" },
    ...overrides,
  };
}

export function mockDecision(overrides?: Partial<DecisionRowFragment>): DecisionRowFragment {
  return {
    id: "action-1",
    decision: ReportDecision.DISMISS,
    createdDate: "2026-12-30T15:00:00Z",
    decidedBy: mockReportedPerson({ displayName: "Sam Staff", username: "sam" }),
    reportCase: { id: "case-1", kind: ReportKind.CHAT_MESSAGE },
    ...overrides,
  };
}

export function mockReportCase(
  overrides?: Partial<StaffReportCaseFragment>,
): StaffReportCaseFragment {
  return {
    ...mockWaitingCase(),
    responsible: mockReportedPerson(),
    copies: [
      {
        number: 1,
        createdDate: "2026-12-29T15:00:00Z",
        lines: [
          {
            part: ReportPart.MESSAGE,
            text: "I know where you live",
            author: mockReportedPerson(),
            writtenAt: "2026-12-29T14:00:00Z",
          },
          {
            part: ReportPart.EARLIER_MESSAGE,
            text: null,
            author: REPORTER,
            writtenAt: "2026-12-29T13:00:00Z",
          },
          { part: ReportPart.CHAT_NAME, text: "Sunday Group", author: null, writtenAt: null },
        ],
        file: { isVideo: false },
      },
    ],
    reports: [
      {
        number: 1,
        reporter: REPORTER,
        createdDate: "2026-12-29T15:00:00Z",
        reason: ReportReason.DANGER,
        note: "He waited outside",
      },
      {
        number: 2,
        reporter: mockReportedPerson({
          username: null,
          firstName: null,
          lastName: null,
          displayName: null,
        }),
        createdDate: "2026-12-29T16:00:00Z",
        reason: ReportReason.OTHER,
        note: null,
      },
    ],
    actions: [],
    ...overrides,
  };
}
