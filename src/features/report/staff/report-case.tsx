import { TypographyH1, TypographyH2, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DismissReports } from "./dismiss-reports";
import type { StaffReportCaseFragment } from "./report-case.generated";
import { ReportedCopy } from "./reported-copy";
import { namesOf, ReportedPerson } from "./reported-person";
import { StaffDate } from "./staff-date";
import { WaitingFacts } from "./waiting-facts";

const HEADING_ID = "report-case";
const LIST_CLASS = "divide-y rounded-xl border bg-card";

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <TypographyH2 className="border-b-0 pb-0 text-lg">{title}</TypographyH2>
      {children}
    </section>
  );
}

export function ReportCase({ reportCase }: { reportCase: StaffReportCaseFragment }) {
  const t = useTranslations();
  const { id, kind, waiting, responsible, copies, reports, actions } = reportCase;

  return (
    <>
      <div>
        <div id={HEADING_ID} tabIndex={-1}>
          <TypographyH1 className="text-left text-3xl">
            {t(`report.staff.kind.${kind}`)}
          </TypographyH1>
        </div>
        {waiting ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <WaitingFacts waiting={waiting} />
            {waiting.urgent ? (
              <Link href="/reports/procedure" className="text-sm underline hover:text-primary">
                {t("report.staff.procedure.title")}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      <Part title={t("report.staff.copies.title")}>
        {copies.map((copy) => (
          <ReportedCopy key={copy.number} caseId={id} copy={copy} />
        ))}
      </Part>

      <Part title={t("report.staff.responsible.title")}>
        {responsible ? (
          <ReportedPerson person={responsible} />
        ) : (
          <TypographyP>{t("report.staff.responsible.nobody")}</TypographyP>
        )}
      </Part>

      <Part title={t("report.staff.reportsTitle")}>
        <ul className={LIST_CLASS}>
          {reports.map(({ number, reporter, createdDate, reason, note }) => (
            <li key={number} className="px-4 py-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <ReportedPerson person={reporter} />
                <TypographyMuted as="span">
                  <StaffDate date={createdDate} />
                </TypographyMuted>
              </div>
              <TypographyP>{t(`report.reason.${reason}`)}</TypographyP>
              {note ? (
                <TypographyP className="whitespace-pre-wrap wrap-anywhere">{`“${note}”`}</TypographyP>
              ) : null}
            </li>
          ))}
        </ul>
      </Part>

      {actions.length > 0 ? (
        <Part title={t("report.staff.decisionsTitle")}>
          <ul className={LIST_CLASS}>
            {actions.map(({ id: actionId, decision, decidedBy, createdDate }) => (
              <li key={actionId} className="flex flex-wrap items-baseline gap-x-2 px-4 py-3">
                <TypographyP as="span" className="wrap-anywhere">
                  {t(`report.staff.decision.${decision}`, { name: namesOf(decidedBy, t)[0] })}
                </TypographyP>
                <TypographyMuted as="span">
                  <StaffDate date={createdDate} />
                </TypographyMuted>
              </li>
            ))}
          </ul>
        </Part>
      ) : null}

      <DismissReports
        caseId={id}
        lastReportNumber={waiting ? Math.max(...reports.map(({ number }) => number)) : null}
        headingId={HEADING_ID}
      />
    </>
  );
}
