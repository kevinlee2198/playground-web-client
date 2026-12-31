import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { ReportedCopyFragment } from "./report-case.generated";
import { ReportedFile } from "./reported-file";
import { ReportedPerson } from "./reported-person";
import { StaffDate } from "./staff-date";

interface ReportedCopyProps {
  caseId: string;
  copy: ReportedCopyFragment;
}

export function ReportedCopy({ caseId, copy: { number, createdDate, lines, file } }: ReportedCopyProps) {
  const t = useTranslations("report.staff");

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <TypographyMuted>
        <StaffDate date={createdDate} sentence="copies.asOf" />
      </TypographyMuted>
      {lines.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {lines.map(({ part, text, author, writtenAt }, index) => (
            <li key={index}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <TypographyMuted as="span">{t(`part.${part}`)}</TypographyMuted>
                {author ? <ReportedPerson person={author} /> : null}
                {writtenAt ? (
                  <TypographyMuted as="span">
                    <StaffDate date={writtenAt} />
                  </TypographyMuted>
                ) : null}
              </div>
              <TypographyP className={text === null ? "italic" : "whitespace-pre-wrap wrap-anywhere"}>
                {text ?? t("copies.picture")}
              </TypographyP>
            </li>
          ))}
        </ul>
      ) : null}
      {file ? (
        <ReportedFile caseId={caseId} copyNumber={number} isVideo={file.isVideo} />
      ) : null}
      {lines.length === 0 && !file ? <TypographyP>{t("copies.empty")}</TypographyP> : null}
    </div>
  );
}
