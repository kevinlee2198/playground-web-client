import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { TeamRecordsQuery } from "./team-page.generated";

type Tables = NonNullable<NonNullable<TeamRecordsQuery["league"]>["season"]>["tables"];

export function TeamRecord({ tables, teamId }: { tables: Tables; teamId: string }) {
  const t = useTranslations("leagues");
  const isOwnRow = ({ team }: Tables[number]["rows"][number]) => team.id === teamId;
  const table = tables.find(({ rows }) => rows.some(isOwnRow));
  const record = table?.rows.find(isOwnRow);
  if (!table || !record || record.gamesPlayed === 0) {
    return <TypographyMuted>{t("team.noRecord")}</TypographyMuted>;
  }

  const { rank, wins, ties, losses } = record;
  const isSplit = tables.some(({ division }) => division);
  const place = isSplit
    ? t("team.placeInDivision", {
        rank,
        division: table.division?.name ?? t("divisions.otherTeams"),
      })
    : t("team.place", { rank });
  return (
    <TypographyMuted className="wrap-anywhere">
      {t("team.record", { place, wins, ties, losses })}
    </TypographyMuted>
  );
}
