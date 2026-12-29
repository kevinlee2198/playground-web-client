import type { DraftOf } from "@/features/game-page/scoreboard/score-draft";
import { type ScoreIssue, ScoreRows } from "@/features/game-page/scoreboard/score-rows";

interface PointsFieldsProps {
  value: DraftOf<"points">;
  onChange: (value: DraftOf<"points">) => void;
  nameA: string;
  nameB: string;
  isSaving: boolean;
  issues: ScoreIssue[];
}

export function PointsFields({
  value,
  onChange,
  nameA,
  nameB,
  isSaving,
  issues,
}: PointsFieldsProps) {
  return (
    <ScoreRows
      rows={[
        { entry: "a", label: nameA, value: value.a },
        { entry: "b", label: nameB, value: value.b },
      ]}
      onEnter={(side, points) => onChange({ ...value, [side]: points })}
      isSaving={isSaving}
      issues={issues}
    />
  );
}
