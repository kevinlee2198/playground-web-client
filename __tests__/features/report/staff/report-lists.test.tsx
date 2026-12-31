import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { readReportDecisions as ReadReportDecisions } from "@/features/report/reads/read-report-decisions";
import { ReportKind } from "@/graphql/enums.generated";
import { buildConnection } from "../../../../tests/fixtures/mock-data/connection";
import {
  mockDecision,
  mockReportedPerson,
  mockWaitingCase,
} from "../../../../tests/fixtures/mock-data/reports";
import { stubIntersectionObserver } from "../../../helpers/intersection-observer";
import { renderWithMessages } from "../../../helpers/render-with-messages";

const { readReportDecisions } = vi.hoisted(() => ({
  readReportDecisions: vi.fn<typeof ReadReportDecisions>(),
}));

vi.mock("@/features/report/reads/read-report-decisions", () => ({ readReportDecisions }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { DecidedCases } from "@/features/report/staff/decided-cases";
import { WaitingCases } from "@/features/report/staff/waiting-cases";

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const waitingCases = (count: number) =>
  Array.from({ length: count }, (_, index) => mockWaitingCase({ id: `case-${index}` }));

describe("the waiting cases", () => {
  it("say what, whether it is urgent, how many reports and since when, in the server's order", () => {
    renderWithMessages(
      <WaitingCases
        cases={[
          mockWaitingCase(),
          mockWaitingCase({
            id: "case-2",
            kind: ReportKind.GAME,
            waiting: { urgent: false, count: 1, since: "2026-12-28T15:00:00Z" },
          }),
        ]}
      />,
    );

    const [urgent, other] = screen.getAllByRole("link");
    expect(urgent).toHaveAttribute("href", "/reports/case-1");
    expect(urgent).toHaveTextContent(/^MessageUrgent2 reportssince Dec 29, 2026, 10:00\sAM$/);
    expect(other).toHaveAttribute("href", "/reports/case-2");
    expect(other).toHaveTextContent(/^Game1 reportsince Dec 28, 2026, 10:00\sAM$/);
  });

  it("say so when nothing is waiting", () => {
    renderWithMessages(<WaitingCases cases={[]} />);

    expect(screen.getByText("Nothing is waiting.")).toBeInTheDocument();
  });

  it.each([
    [99, 0],
    [100, 1],
  ])("of %i say %i times that they are only the first 100", (count, times) => {
    renderWithMessages(<WaitingCases cases={waitingCases(count)} />);

    expect(screen.queryAllByText("The first 100")).toHaveLength(times);
  });
});

describe("the decided cases", () => {
  it("say what was done, by whom and when, and go on where the first page ends", async () => {
    const { intersect } = stubIntersectionObserver();
    readReportDecisions.mockResolvedValue({
      kind: "loaded",
      data: buildConnection([
        mockDecision({
          id: "action-2",
          reportCase: { id: "case-2", kind: ReportKind.PERSON },
          decidedBy: mockReportedPerson({
            displayName: null,
            firstName: null,
            lastName: null,
            username: null,
          }),
        }),
      ]),
    });
    renderWithMessages(
      <DecidedCases
        firstPage={{
          ...buildConnection([mockDecision()]),
          pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
        }}
      />,
    );
    expect(screen.getByRole("link")).toHaveTextContent(
      /^MessageDismissed by Sam StaffDec 30, 2026, 10:00\sAM$/,
    );

    await intersect();

    expect(await screen.findByText("Dismissed by Athlete")).toBeInTheDocument();
    expect(readReportDecisions).toHaveBeenCalledExactlyOnceWith({ after: "cursor-1" });
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/reports/case-1",
      "/reports/case-2",
    ]);
  });

  it("say so when nothing was decided", () => {
    renderWithMessages(<DecidedCases firstPage={buildConnection([])} />);

    expect(screen.getByText("Nothing was decided yet.")).toBeInTheDocument();
  });
});
