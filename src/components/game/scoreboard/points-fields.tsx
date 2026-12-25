import type { DraftOf } from "@/components/game/scoreboard/score-draft";
import { ScoreInput } from "@/components/game/scoreboard/score-input";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { useId } from "react";

interface PointsFieldsProps {
  value: DraftOf<"points">;
  onChange: (value: DraftOf<"points">) => void;
  nameA: string;
  nameB: string;
  disabled: boolean;
  errors: ({ message: string } | undefined)[];
}

export function PointsFields({
  value,
  onChange,
  nameA,
  nameB,
  disabled,
  errors,
}: PointsFieldsProps) {
  const id = useId();

  return (
    <>
      <div className="flex items-center gap-4">
        {([["a", nameA], ["b", nameB]] as const).map(([side, name]) => (
          <Field key={side} className="flex-1">
            <FieldLabel htmlFor={id + side}>{name}</FieldLabel>
            <ScoreInput
              id={id + side}
              value={value[side]}
              onChange={(points) => onChange({ ...value, [side]: points })}
              disabled={disabled}
              placeholder="0"
            />
          </Field>
        ))}
      </div>
      <FieldError errors={errors} />
    </>
  );
}
