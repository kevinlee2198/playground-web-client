import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { ReportCase } from "@/features/report/staff/report-case";
import { ReportCaseDocument } from "@/features/report/staff/report-case.generated";
import { StaffPage, staffMetadata } from "@/features/report/staff/staff-page";
import { readFor } from "@/lib/graphql/read-for";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

interface PageProps {
  params: Promise<{ id: string }>;
}

const readCase = cache((id: string) =>
  readFor("person", ReportCaseDocument, { id }, ({ reportCase }) => reportCase),
);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return staffMetadata(await readCase(id), "Report");
}

export default function ReportCasePage({ params }: PageProps) {
  return pageFor("anyone", async () => {
    const { id } = await params;
    const read = await readCase(id);
    if (read.kind === "failed") return <PageNotLoaded />;
    if (read.kind !== "loaded") notFound();

    return (
      <StaffPage>
        <ReportCase reportCase={read.data} />
      </StaffPage>
    );
  });
}
