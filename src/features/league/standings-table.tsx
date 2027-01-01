import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TypographyMuted } from "@/components/ui/typography";
import { AheadBy, type SportType } from "@/graphql/enums.generated";
import { cn } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import type { StandingsRowFragment } from "./standings-table.generated";

const NUMBER_CELL = "px-1.5 text-right tabular-nums sm:px-3";
export const WIDE_SCREEN_ONLY = "hidden sm:table-cell";
const COUNTS = ["gamesPlayed", "wins", "ties", "losses"] as const;
const TOTALS = ["for", "against", "difference"] as const;

export const TOTALS_OF = {
  BASEBALL: "runs",
  BASKETBALL: "points",
  FOOTBALL: "points",
  PICKLEBALL: "sets",
  SOCCER: "goals",
  TENNIS: "sets",
  VOLLEYBALL: "sets",
} as const satisfies Record<SportType, string>;

interface NumberHeadProps {
  short: string;
  full: string;
  className?: string;
}

function NumberHead({ short, full, className }: NumberHeadProps) {
  return (
    <TableHead className={cn(NUMBER_CELL, className)}>
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{full}</span>
    </TableHead>
  );
}

function AheadMark({ aheadBy, sportType }: { aheadBy: AheadBy; sportType: SportType }) {
  const t = useTranslations("leagues.table");

  return (
    <TypographyMuted className="text-xs font-normal">
      <span className="sr-only">{t("aboveNext")}</span>{" "}
      {aheadBy === AheadBy.HEAD_TO_HEAD
        ? t("gamesBetween")
        : t(`totals.${TOTALS_OF[sportType]}.difference`)}
    </TypographyMuted>
  );
}

interface StandingsTableProps {
  name?: string;
  rows: StandingsRowFragment[];
  sportType: SportType;
  ownTeamIds: string[];
}

export function StandingsTable({ name, rows, sportType, ownTeamIds }: StandingsTableProps) {
  const t = useTranslations("leagues.table");
  const format = useFormatter();
  const goesBy = rows.some(({ points }) => points !== null) ? "points" : "winPct";

  function totalsOf({ scoreFor, scoreAgainst }: StandingsRowFragment) {
    return {
      for: scoreFor,
      against: scoreAgainst,
      difference: format.number(scoreFor - scoreAgainst, { signDisplay: "exceptZero" }),
    };
  }

  function standingOf({ points, winPct }: StandingsRowFragment) {
    if (points !== null) return points;
    return winPct === null ? "–" : format.number(winPct, { style: "percent" });
  }

  return (
    <Table aria-label={name}>
      <TableHeader>
        <TableRow>
          <NumberHead short="#" full={t("rank")} />
          <TableHead>{t("team")}</TableHead>
          {COUNTS.map((count) => (
            <NumberHead key={count} short={t(`short.${count}`)} full={t(`full.${count}`)} />
          ))}
          {TOTALS.map((total) => (
            <NumberHead
              key={total}
              short={t(`short.${total}`)}
              full={t(`totals.${TOTALS_OF[sportType]}.${total}`)}
              className={WIDE_SCREEN_ONLY}
            />
          ))}
          <NumberHead short={t(`short.${goesBy}`)} full={t(`full.${goesBy}`)} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const isOwn = ownTeamIds.includes(row.team.id);
          const totals = totalsOf(row);
          return (
            <TableRow key={row.team.id} className={cn(isOwn && "bg-muted/50")}>
              <TableCell className={NUMBER_CELL}>{row.rank}</TableCell>
              <TableHead scope="row" className="w-full py-2 whitespace-normal wrap-anywhere">
                {row.team.name}
                {isOwn ? (
                  <TypographyMuted className="text-xs font-normal">{t("ownTeam")}</TypographyMuted>
                ) : null}
                {row.aheadBy ? <AheadMark aheadBy={row.aheadBy} sportType={sportType} /> : null}
              </TableHead>
              {COUNTS.map((count) => (
                <TableCell key={count} className={NUMBER_CELL}>
                  {row[count]}
                </TableCell>
              ))}
              {TOTALS.map((total) => (
                <TableCell key={total} className={cn(NUMBER_CELL, WIDE_SCREEN_ONLY)}>
                  {totals[total]}
                </TableCell>
              ))}
              <TableCell className={cn(NUMBER_CELL, "font-semibold")}>{standingOf(row)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
