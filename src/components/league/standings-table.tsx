import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TypographyMuted } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { useFormatter, useTranslations } from "next-intl";
import type { StandingsRowFragment } from "./standings-table.generated";

const NUMBER_CELL = "px-1.5 text-right tabular-nums sm:px-3";
const WIDE_SCREEN_ONLY = "hidden sm:table-cell";
const COUNTS = ["gamesPlayed", "wins", "ties", "losses"] as const;

export function StandingsTable({ rows }: { rows: StandingsRowFragment[] }) {
  const t = useTranslations("leagues.table");
  const format = useFormatter();

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className={NUMBER_CELL}>
              <span aria-hidden="true">#</span>
              <span className="sr-only">{t("rank")}</span>
            </TableHead>
            <TableHead>{t("team")}</TableHead>
            {COUNTS.map((count) => (
              <TableHead key={count} className={NUMBER_CELL}>
                <span aria-hidden="true">{t(`short.${count}`)}</span>
                <span className="sr-only">{t(`full.${count}`)}</span>
              </TableHead>
            ))}
            <TableHead className={cn(NUMBER_CELL, WIDE_SCREEN_ONLY)}>
              <span aria-hidden="true">{t("short.winPct")}</span>
              <span className="sr-only">{t("full.winPct")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.team.id}>
              <TableCell className={NUMBER_CELL}>{row.rank}</TableCell>
              <TableHead scope="row" className="w-full py-2 whitespace-normal wrap-anywhere">
                {row.team.name}
              </TableHead>
              {COUNTS.map((count) => (
                <TableCell key={count} className={NUMBER_CELL}>
                  {row[count]}
                </TableCell>
              ))}
              <TableCell className={cn(NUMBER_CELL, WIDE_SCREEN_ONLY)}>
                {row.winPct === null ? "–" : format.number(row.winPct, { style: "percent" })}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TypographyMuted className="mt-4">{t("legend")}</TypographyMuted>
      <TypographyMuted>{t("confirmedOnly")}</TypographyMuted>
    </>
  );
}
