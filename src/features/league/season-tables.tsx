import { TypographyMuted } from "@/components/ui/typography";
import type { SportType } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { DivisionSection } from "./division-section";
import type { OwnTeamFragment } from "./league-page.generated";
import { NothingYet } from "./nothing-yet";
import { ownDivisionsFirst } from "./own-divisions-first";
import { StandingsTable, TOTALS_OF } from "./standings-table";
import type { SeasonTableFragment } from "./standings-table.generated";

interface SeasonTablesProps {
  tables: SeasonTableFragment[];
  sportType: SportType;
  ownTeams: OwnTeamFragment[];
  divisionId?: string;
}

export function SeasonTables({ tables, sportType, ownTeams, divisionId }: SeasonTablesProps) {
  const t = useTranslations("leagues");
  const isSplit = tables.some(({ division }) => division);
  const shown = divisionId
    ? tables.filter(({ division }) => division?.id === divisionId)
    : ownDivisionsFirst(tables, ({ division }) => division?.id, ownTeams);
  const rows = shown.flatMap((table) => table.rows);
  if (rows.length === 0) return <NothingYet missing="teams.none" />;

  const ownTeamIds = ownTeams.map(({ id }) => id);

  function tableOf({ division, rows }: SeasonTableFragment) {
    if (!isSplit) return <StandingsTable rows={rows} sportType={sportType} ownTeamIds={ownTeamIds} />;

    const name = division?.name ?? t("divisions.otherTeams");
    return (
      <DivisionSection key={division?.id ?? "none"} name={name}>
        {rows.length > 0 ? (
          <StandingsTable name={name} rows={rows} sportType={sportType} ownTeamIds={ownTeamIds} />
        ) : (
          <TypographyMuted>{t("teams.none")}</TypographyMuted>
        )}
      </DivisionSection>
    );
  }

  const totals = TOTALS_OF[sportType];
  const hasPoints = rows.some(({ points }) => points !== null);
  return (
    <div className="space-y-4">
      {shown.map(tableOf)}
      <div>
        <TypographyMuted>{t(hasPoints ? "table.legendWithPoints" : "table.legend")}</TypographyMuted>
        <TypographyMuted className="hidden sm:block">
          {t(`table.totals.${totals}.legend`)}
        </TypographyMuted>
        {rows.some(({ aheadBy }) => aheadBy) ? (
          <TypographyMuted>
            {t("table.legendAhead", { difference: t(`table.totals.${totals}.difference`) })}
          </TypographyMuted>
        ) : null}
        <TypographyMuted>{t("table.whatCounts")}</TypographyMuted>
      </div>
    </div>
  );
}
