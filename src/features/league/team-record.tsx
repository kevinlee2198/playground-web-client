import { TypographyMuted } from "@/components/ui/typography";
import { useTranslations } from "next-intl";
import type { TeamRecordsQuery } from "./team-page.generated";

type Tables = NonNullable<NonNullable<TeamRecordsQuery["league"]>["season"]>["tables"];

export function TeamRecord({ tables, teamId }: { tables: Tables; teamId: string }) {
  const t = useTranslations("leagues");
  const isOfTeam = ({ team }: Tables[number]["rows"][number]) => team.id === teamId;
  const table = tables.find(({ rows }) => rows.some(isOfTeam));
  const record = table?.rows.find(isOfTeam);
  if (!table || !record || record.gamesPlayed === 0) {
    return <TypographyMuted>{t("team.noRecord")}</TypographyMuted>;
  }

  const { rank, wins, ties, losses } = record;
  const isSplit = tables.some(({ division }) => division);
  const placeInTable = t("team.place", { rank });
  const placeInPart = table.division
    ? t("team.placeInDivision", { place: placeInTable, division: table.division.name })
    : t("team.placeAmongOtherTeams", { place: placeInTable });
  const place = isSplit ? placeInPart : placeInTable;
  return (
    <TypographyMuted className="wrap-anywhere">
      {t("team.record", { place, wins, ties, losses })}
    </TypographyMuted>
  );
}
