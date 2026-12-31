import { readFor, readRoute } from "@/lib/graphql/read-for";
import { ReportedFileDocument } from "@/features/report/reads/reported-file.generated";

interface AskedFile {
  caseId: string;
  copyNumber: number;
}

export const GET = readRoute(({ caseId, copyNumber }: AskedFile) =>
  readFor(
    "person",
    ReportedFileDocument,
    { caseId },
    ({ reportCase }) => reportCase?.copies.find(({ number }) => number === copyNumber)?.file?.url,
  ),
);
