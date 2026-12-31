import { Badge } from "@/components/ui/badge";
import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import { StaffDate } from "./staff-date";
import type { WaitingFactsFragment } from "./waiting-cases.generated";

export function WaitingFacts({ waiting }: { waiting: WaitingFactsFragment }) {
  const t = useTranslations("report.staff");

  return (
    <>
      {waiting.urgent ? <Badge variant="destructive">{t("urgent")}</Badge> : null}
      <TypographyMuted as="span">{t("reports", { count: waiting.count })}</TypographyMuted>
      <TypographyMuted as="span">
        <StaffDate date={waiting.since} sentence="since" />
      </TypographyMuted>
    </>
  );
}
