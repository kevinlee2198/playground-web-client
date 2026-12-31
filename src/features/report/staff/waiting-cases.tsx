import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import { CASE_LIST_CLASS, CaseRow } from "./case-row";
import { NothingHere } from "./nothing-here";
import type { WaitingCaseFragment } from "./waiting-cases.generated";
import { WaitingFacts } from "./waiting-facts";

const MOST_THE_SERVER_GIVES = 100;

export function WaitingCases({ cases }: { cases: WaitingCaseFragment[] }) {
  const t = useTranslations("report.staff");
  if (cases.length === 0) return <NothingHere text={t("nothingWaiting")} />;

  return (
    <>
      <ul className={CASE_LIST_CLASS}>
        {cases.map((reportCase) => (
          <li key={reportCase.id}>
            <CaseRow reportCase={reportCase}>
              {reportCase.waiting ? <WaitingFacts waiting={reportCase.waiting} /> : null}
            </CaseRow>
          </li>
        ))}
      </ul>
      {cases.length === MOST_THE_SERVER_GIVES ? (
        <TypographyMuted className="mt-4 text-center">
          {t("firstWaiting", { count: MOST_THE_SERVER_GIVES })}
        </TypographyMuted>
      ) : null}
    </>
  );
}
