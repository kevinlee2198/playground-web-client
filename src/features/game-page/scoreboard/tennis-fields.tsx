import { lostInTiebreak } from "@/features/game/score/side-scores";
import type { DraftOf } from "@/features/game-page/scoreboard/score-draft";
import type { ScoreIssue, ScoreRow } from "@/features/game-page/scoreboard/score-rows";
import { SetCards } from "@/features/game-page/scoreboard/set-cards";
import { useTranslations } from "next-intl";

type TennisSet = DraftOf<"tennis">["sets"][number];

interface TennisFieldsProps {
  value: DraftOf<"tennis">;
  onChange: (value: DraftOf<"tennis">) => void;
  nameA: string;
  nameB: string;
  start: number | null;
  unit: "set" | "game";
  limit: number;
  isSaving: boolean;
  issues: ScoreIssue[];
}

export function TennisFields({
  value,
  onChange,
  nameA,
  nameB,
  start,
  ...cards
}: TennisFieldsProps) {
  const t = useTranslations("game.scoreboard");

  function rowsOf({ a, b, tiebreakA, tiebreakB }: TennisSet) {
    const rows: ScoreRow<keyof TennisSet>[] = [
      { entry: "a", label: nameA, value: a },
      { entry: "b", label: nameB, value: b },
    ];
    if (lostInTiebreak(a, b)) {
      rows.push({ entry: "tiebreakA", label: t("tiebreakOf", { name: nameA }), value: tiebreakA });
    }
    if (lostInTiebreak(b, a)) {
      rows.push({ entry: "tiebreakB", label: t("tiebreakOf", { name: nameB }), value: tiebreakB });
    }
    return rows;
  }

  return (
    <SetCards
      {...cards}
      sets={value.sets}
      onChange={(sets) => onChange({ ...value, sets })}
      newSet={{ a: start, b: start, tiebreakA: null, tiebreakB: null }}
      rowsOf={rowsOf}
    />
  );
}
