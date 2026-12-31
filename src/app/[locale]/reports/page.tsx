import { pageFor } from "@/components/playground/page-for";
import { PageLoadError } from "@/components/playground/page-load-error";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { TypographyH1 } from "@/components/ui/typography";
import { loadReportDecisions } from "@/features/report/reads/load-report-decisions";
import { DecidedCases } from "@/features/report/staff/decided-cases";
import { ReportViews } from "@/features/report/staff/report-views";
import { StaffPage, staffMetadata } from "@/features/report/staff/staff-page";
import { WaitingCases } from "@/features/report/staff/waiting-cases";
import { WaitingReportCasesDocument } from "@/features/report/staff/waiting-cases.generated";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";

const HEADING_ID = "reports";

const readWaiting = cache(() =>
  readFor("person", WaitingReportCasesDocument, {}, ({ waitingReportCases }) => waitingReportCases),
);

export async function generateMetadata(): Promise<Metadata> {
  return staffMetadata(await readWaiting(), "Reports");
}

export default function ReportsPage() {
  return pageFor("anyone", renderReports);
}

async function renderReports() {
  const [waiting, decided] = await Promise.all([readWaiting(), loadReportDecisions({})]);
  if (waiting.kind === "failed") return <PageNotLoaded />;
  if (waiting.kind !== "loaded") notFound();

  const t = await getTranslations("report.staff");
  return (
    <StaffPage isList>
      <TypographyH1 id={HEADING_ID} className="text-left text-3xl">
        {t("title")}
      </TypographyH1>
      <LatestParamsProvider>
        <ReportViews
          waiting={<WaitingCases cases={waiting.data} />}
          decided={
            decided.kind === "loaded" ? (
              <DecidedCases firstPage={decided.data} />
            ) : (
              <PageLoadError headingId={HEADING_ID} changesWith="decided" />
            )
          }
        />
      </LatestParamsProvider>
    </StaffPage>
  );
}
