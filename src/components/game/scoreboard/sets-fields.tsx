import type { DraftOf } from "@/components/game/scoreboard/score-draft";
import type { ScoreIssue } from "@/components/game/scoreboard/score-rows";
import { SetCards } from "@/components/game/scoreboard/set-cards";

interface SetsFieldsProps {
  value: DraftOf<"sets">;
  onChange: (value: DraftOf<"sets">) => void;
  nameA: string;
  nameB: string;
  start: number | null;
  unit: "set" | "game";
  limit: number;
  isSaving: boolean;
  issues: ScoreIssue[];
}

export function SetsFields({ value, onChange, nameA, nameB, start, ...cards }: SetsFieldsProps) {
  return (
    <SetCards
      {...cards}
      sets={value.sets}
      onChange={(sets) => onChange({ ...value, sets })}
      newSet={{ a: start, b: start }}
      rowsOf={({ a, b }) => [
        { entry: "a", label: nameA, value: a },
        { entry: "b", label: nameB, value: b },
      ]}
    />
  );
}
