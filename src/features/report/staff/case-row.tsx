import { TypographyP } from "@/components/ui/typography";
import type { ReportKind } from "@/graphql/enums.generated";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export const CASE_LIST_CLASS = "divide-y overflow-hidden rounded-xl border bg-card";

interface CaseRowProps {
  reportCase: { id: string; kind: ReportKind };
  children: ReactNode;
}

export function CaseRow({ reportCase: { id, kind }, children }: CaseRowProps) {
  const t = useTranslations("report.staff.kind");

  return (
    <Link
      href={`/reports/${id}`}
      className="flex min-h-11 touch-manipulation flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
    >
      <TypographyP as="span" className="font-medium">
        {t(kind)}
      </TypographyP>
      {children}
    </Link>
  );
}
