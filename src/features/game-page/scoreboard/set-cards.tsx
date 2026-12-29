import {
  type ScoreIssue,
  type ScoreRow,
  ScoreRows,
} from "@/features/game-page/scoreboard/score-rows";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { flushSync } from "react-dom";

interface SetCardsProps<SetEntry> {
  sets: SetEntry[];
  onChange: (sets: SetEntry[]) => void;
  newSet: SetEntry;
  rowsOf: (set: SetEntry) => ScoreRow<keyof SetEntry & string>[];
  unit: "set" | "game";
  limit: number;
  isSaving: boolean;
  issues: ScoreIssue[];
}

export function SetCards<SetEntry>({
  sets,
  onChange,
  newSet,
  rowsOf,
  unit,
  limit,
  isSaving,
  issues,
}: SetCardsProps<SetEntry>) {
  const t = useTranslations("game.scoreboard");
  const id = useId();
  const cardsRef = useRef<HTMLDivElement>(null);

  function changeAndFocus(changed: SetEntry[], index: number) {
    flushSync(() => onChange(changed));
    cardsRef.current?.children[index].querySelector("input")?.focus();
  }

  return (
    <div className="flex flex-col gap-3">
      <div ref={cardsRef} className="flex flex-col gap-3">
        {sets.map((set, index) => {
          const number = index + 1;
          const name = t("set", { unit, number });
          return (
            <Card key={index} size="sm" role="group" aria-labelledby={id + index}>
              <CardHeader className="min-h-11 content-center items-center">
                <CardTitle id={id + index}>{name}</CardTitle>
                {sets.length > 1 ? (
                  <CardAction className="row-span-1 self-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="min-h-11 min-w-11"
                      aria-label={t("removeSet", { unit, number })}
                      onClick={() =>
                        changeAndFocus(sets.toSpliced(index, 1), Math.max(index - 1, 0))
                      }
                      disabled={isSaving}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </CardAction>
                ) : null}
              </CardHeader>
              <CardContent>
                <ScoreRows
                  rows={rowsOf(set)}
                  set={name}
                  onEnter={(entry, value) =>
                    onChange(sets.with(index, { ...set, [entry]: value }))
                  }
                  isSaving={isSaving}
                  issues={issues.filter(({ path }) => path?.[1] === index)}
                />
              </CardContent>
            </Card>
          );
        })}
      </div>
      {sets.length < limit ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => changeAndFocus([...sets, newSet], sets.length)}
          disabled={isSaving}
        >
          {t("addSet", { unit })}
        </Button>
      ) : null}
    </div>
  );
}
