"use client";

import { EndOfList } from "@/components/playground/end-of-list";
import { TypographyMuted } from "@/components/ui/typography";
import { useNextPages, type Page } from "@/hooks/use-next-pages";
import { useTranslations } from "next-intl";
import { readReportDecisions } from "../reads/read-report-decisions";
import { CASE_LIST_CLASS, CaseRow } from "./case-row";
import type { DecisionRowFragment } from "./decided-cases.generated";
import { namesOf } from "./reported-person";
import { NothingHere } from "./nothing-here";
import { StaffDate } from "./staff-date";

function decisionRowId(actionId: string) {
  return `decision-${actionId}`;
}

export function DecidedCases({ firstPage }: { firstPage: Page<{ node: DecisionRowFragment }> }) {
  const t = useTranslations();
  const { edges, ...endOfList } = useNextPages(firstPage, (after) =>
    readReportDecisions({ after }),
  );
  const last = edges.at(-1)?.node;
  if (!last) return <NothingHere text={t("report.staff.nothingDecided")} />;

  return (
    <>
      <ul className={CASE_LIST_CLASS}>
        {edges.map(({ node: { id, decision, decidedBy, createdDate, reportCase } }) => (
          <li key={id} id={decisionRowId(id)}>
            <CaseRow reportCase={reportCase}>
              <TypographyMuted as="span" className="wrap-anywhere">
                {t(`report.staff.decision.${decision}`, { name: namesOf(decidedBy, t)[0] })}
              </TypographyMuted>
              <TypographyMuted as="span">
                <StaffDate date={createdDate} />
              </TypographyMuted>
            </CaseRow>
          </li>
        ))}
      </ul>
      <EndOfList {...endOfList} headingId={decisionRowId(last.id)} />
    </>
  );
}
