import type { DraftOf } from "@/components/game/scoreboard/score-draft";
import { ScoreInput } from "@/components/game/scoreboard/score-input";
import { SetTable } from "@/components/game/scoreboard/set-table";
import { FieldError } from "@/components/ui/field";

interface SetsFieldsProps {
  value: DraftOf<"sets">;
  onChange: (value: DraftOf<"sets">) => void;
  nameA: string;
  nameB: string;
  unit: "set" | "game";
  disabled: boolean;
  errors: ({ message: string } | undefined)[];
}

export function SetsFields({
  value,
  onChange,
  nameA,
  nameB,
  unit,
  disabled,
  errors,
}: SetsFieldsProps) {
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
          <ScoreInput
            className="w-16"
            aria-label={label}
            value={set[side]}
            onChange={(points) => enter({ [side]: points ?? 0 })}
            disabled={disabled}
          />
        )}
      </SetTable>
      <FieldError errors={errors} />
    </>
  );
}
