import { TypographyMuted } from "@/components/ui/typography";
import type { SportType } from "@/graphql/enums.generated";
import { useTranslations } from "next-intl";
import { DivisionSection } from "./division-section";
import type { OwnTeamFragment } from "./league-page.generated";
import { NothingYet } from "./nothing-yet";
import { ownDivisionsFirst } from "./own-divisions-first";
import { StandingsTable, type ScoreUnit } from "./standings-table";
import type { SeasonTableFragment } from "./standings-table.generated";

const SCORE_UNIT_OF: Record<SportType, ScoreUnit> = {
  BASEBALL: "runs",
  BASKETBALL: "points",
  FOOTBALL: "points",
  PICKLEBALL: "sets",
  SOCCER: "goals",
  TENNIS: "sets",
  VOLLEYBALL: "sets",
};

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
  const goesBy = rows.some(({ points }) => points !== null) ? "points" : "winPct";
  const scoreUnit = SCORE_UNIT_OF[sportType];

  function tableOf({ division, rows }: SeasonTableFragment) {
    const key = division?.id ?? "none";
    const name = isSplit ? (division?.name ?? t("divisions.otherTeams")) : undefined;
    const table = (
      <StandingsTable
        key={key}
        name={name}
        rows={rows}
        goesBy={goesBy}
        scoreUnit={scoreUnit}
        ownTeamIds={ownTeamIds}
      />
    );
    if (name === undefined) return table;

    return (
      <DivisionSection key={key} name={name}>
        {rows.length > 0 ? table : <TypographyMuted>{t("teams.none")}</TypographyMuted>}
      </DivisionSection>
    );
  }

  return (
    <div className="space-y-4">
      {shown.map(tableOf)}
      <div>
        <TypographyMuted>
          {t(goesBy === "points" ? "table.legendWithPoints" : "table.legend")}
        </TypographyMuted>
        <TypographyMuted className="hidden sm:block">
          {t(`table.totals.${scoreUnit}.legend`)}
        </TypographyMuted>
        {rows.some(({ aheadBy }) => aheadBy) ? (
          <TypographyMuted>
            {t("table.legendAhead", { difference: t(`table.totals.${scoreUnit}.difference`) })}
          </TypographyMuted>
        ) : null}
        <TypographyMuted>{t("table.whatCounts")}</TypographyMuted>
      </div>
    </div>
  );
}
