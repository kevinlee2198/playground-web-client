import type { DraftOf } from "@/components/game/scoreboard/score-draft";
import { ScoreInput } from "@/components/game/scoreboard/score-input";
import { SetTable } from "@/components/game/scoreboard/set-table";
import { FieldError } from "@/components/ui/field";
import { useTranslations } from "next-intl";

const TIEBREAK_OF = { a: "tiebreakA", b: "tiebreakB" } as const;

interface TennisFieldsProps {
  value: DraftOf<"tennis">;
  onChange: (value: DraftOf<"tennis">) => void;
  nameA: string;
  nameB: string;
  unit: "set" | "game";
  disabled: boolean;
  errors: ({ message: string } | undefined)[];
}

export function TennisFields({
  value,
  onChange,
  nameA,
  nameB,
  unit,
  disabled,
  errors,
}: TennisFieldsProps) {
  const t = useTranslations("game.scoreboard");

  return (
    <>
      <SetTable
        sets={value.sets}
        onChange={(sets) => onChange({ ...value, sets })}
        nameA={nameA}
        nameB={nameB}
        unit={unit}
        disabled={disabled}
      >
        {(set, side, label, enter) => (
          <div className="flex items-center gap-1">
            <ScoreInput
              className="w-16"
              aria-label={label}
              value={set[side]}
              onChange={(games) => enter({ [side]: games ?? 0 })}
              disabled={disabled}
            />
            <ScoreInput
              className="w-16"
              aria-label={`${label} ${t("tiebreakPoints")}`}
              placeholder={t("tiebreakPoints")}
              value={set[TIEBREAK_OF[side]]}
              onChange={(points) => enter({ [TIEBREAK_OF[side]]: points })}
              disabled={disabled}
            />
          </div>
        )}
      </SetTable>
      <FieldError errors={errors} />
    </>
  );
}
