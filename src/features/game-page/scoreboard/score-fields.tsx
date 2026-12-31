import { PointsFields } from "@/features/game-page/scoreboard/points-fields";
import type { ScoreDraft } from "@/features/game-page/scoreboard/score-draft";
import type { ScoreIssue } from "@/features/game-page/scoreboard/score-rows";
import { SetsFields } from "@/features/game-page/scoreboard/sets-fields";
import { TennisFields } from "@/features/game-page/scoreboard/tennis-fields";
import type { SportType } from "@/graphql/enums.generated";
import { getSetUnit } from "@/lib/constants";

interface ScoreFieldsProps {
  sport: SportType;
  draft: ScoreDraft;
  onChange: (draft: ScoreDraft) => void;
  nameA: string;
  nameB: string;
  start: number | null;
  limit: number;
  isSaving: boolean;
  issues: ScoreIssue[];
}

export function ScoreFields({ sport, draft, start, limit, ...shared }: ScoreFieldsProps) {
  const cards = { start, unit: getSetUnit(sport), limit };
  switch (draft.kind) {
    case "points":
      return <PointsFields value={draft} {...shared} />;
    case "sets":
      return <SetsFields value={draft} {...shared} {...cards} />;
    case "tennis":
      return <TennisFields value={draft} {...shared} {...cards} />;
  }
}
