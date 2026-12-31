import { pageFor } from "@/components/playground/page-for";
import { PageNotLoaded } from "@/components/playground/page-not-loaded";
import { TypographyH1, TypographyP } from "@/components/ui/typography";
import { loadDecidesReports } from "@/features/report/reads/load-decides-reports";
import { StaffPage, staffMetadata } from "@/features/report/staff/staff-page";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";

const readRight = cache(async () => {
  const read = await loadDecidesReports({});
  return read.kind === "loaded" && !read.data ? ({ kind: "notFound" } as const) : read;
});

export async function generateMetadata(): Promise<Metadata> {
  return staffMetadata(await readRight(), "Procedure");
}

export default function ProcedurePage() {
  return pageFor("anyone", async () => {
    const read = await readRight();
    if (read.kind === "failed") return <PageNotLoaded />;
    if (read.kind !== "loaded") notFound();

    const t = await getTranslations("report.staff.procedure");
    return (
      <StaffPage>
        <TypographyH1 className="text-left text-3xl">{t("title")}</TypographyH1>
        <TypographyP>{t("notWritten")}</TypographyP>
      </StaffPage>
    );
  });
}
