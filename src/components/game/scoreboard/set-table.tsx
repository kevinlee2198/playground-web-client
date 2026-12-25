import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TypographyMuted } from "@/components/ui/typography";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export type SetSide = "a" | "b";

interface SetTableProps<SetEntry> {
  sets: SetEntry[];
  onChange: (sets: SetEntry[]) => void;
  nameA: string;
  nameB: string;
  unit: "set" | "game";
  disabled: boolean;
  children: (
    set: SetEntry,
    side: SetSide,
    label: string,
    enter: (entry: Partial<SetEntry>) => void,
  ) => ReactNode;
}

export function SetTable<SetEntry>({
  sets,
  onChange,
  nameA,
  nameB,
  unit,
  disabled,
  children,
}: SetTableProps<SetEntry>) {
  const t = useTranslations("game.scoreboard");
  const remove = t(unit === "game" ? "removeGame" : "removeSet");

  if (sets.length === 0) {
    return <TypographyMuted className="text-center">{t("noScores")}</TypographyMuted>;
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[150px]">{t("user")}</TableHead>
            {sets.map((_, index) => (
              <TableHead key={index} className="text-center">
                <div className="flex items-center justify-center gap-2">
                  {t(unit)} {index + 1}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`${remove} ${index + 1}`}
                    onClick={() => onChange(sets.toSpliced(index, 1))}
                    disabled={disabled}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {([["a", nameA], ["b", nameB]] as const).map(([side, name]) => (
            <TableRow key={side}>
              <TableCell className="font-medium">{name}</TableCell>
              {sets.map((set, index) => (
                <TableCell key={index}>
                  {children(set, side, `${name} ${t(unit)} ${index + 1}`, (entry) =>
                    onChange(sets.with(index, { ...set, ...entry })),
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
