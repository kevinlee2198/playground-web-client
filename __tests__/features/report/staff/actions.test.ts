import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { dismissReports } from "@/features/report/staff/actions";
import { DecideReportDocument } from "@/features/report/staff/actions.generated";
import { describeChange, stubBackend } from "../../../helpers/game-action";

stubBackend();

describeChange("dismissReports", {
  call: (owner) => dismissReports(owner, "case-1", 2),
  document: DecideReportDocument,
  answer: { decideReport: { __typename: "DecideReportResponse" } },
  input: { caseId: "case-1", lastReportNumber: 2, decision: "DISMISS" },
});
