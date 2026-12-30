import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { TeamRecordFragment } from "./team-record.generated";

export function TeamRecord({ record }: { record: TeamRecordFragment | undefined }) {
  const t = useTranslations("leagues.team");
  if (!record || record.gamesPlayed === 0) {
    return <TypographyMuted>{t("noRecord")}</TypographyMuted>;
  }

  const { rank, wins, ties, losses } = record;
  return <TypographyMuted>{t("record", { rank, wins, ties, losses })}</TypographyMuted>;
}
