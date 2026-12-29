import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useTranslations } from "next-intl";
import { useId } from "react";

export interface ScoreIssue {
  message: string;
  path?: readonly unknown[];
}

export interface ScoreRow<Entry extends string> {
  entry: Entry;
  label: string;
  value: number | null;
}

interface ScoreRowsProps<Entry extends string> {
  rows: ScoreRow<Entry>[];
  set?: string;
  onEnter: (entry: Entry, value: number | null) => void;
  isSaving: boolean;
  issues: ScoreIssue[];
}

export function ScoreRows<Entry extends string>({
  rows,
  set,
  onEnter,
  isSaving,
  issues,
}: ScoreRowsProps<Entry>) {
  const t = useTranslations("game.scoreboard");
  const id = useId();
  const errorId = `${id}error`;

  return (
    <FieldGroup className="gap-3">
      {rows.map(({ entry, label, value }) => {
        const isInvalid = issues.some(({ path }) => path?.at(-1) === entry) || undefined;
        return (
          <Field key={entry} orientation="horizontal" data-invalid={isInvalid}>
            <FieldLabel htmlFor={id + entry} className="min-w-0 wrap-anywhere">
              {label}
            </FieldLabel>
            <Input
              id={id + entry}
              aria-label={set ? t("inSet", { label, set }) : undefined}
              aria-invalid={isInvalid}
              aria-describedby={isInvalid && errorId}
              type="number"
              inputMode="numeric"
              min={0}
              value={Number.isNaN(value) ? "" : (value ?? "")}
              onChange={({ target }) => {
                const isEmpty = target.value === "" && !target.validity.badInput;
                onEnter(entry, isEmpty ? null : target.valueAsNumber);
              }}
              onFocus={({ target }) => {
                target.select();
                if (!target.matches(":active")) target.scrollIntoView({ block: "nearest" });
              }}
              onMouseUp={(event) => event.preventDefault()}
              onWheel={({ currentTarget }) => currentTarget.blur()}
              readOnly={isSaving}
              className="h-11 w-20 shrink-0 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
          </Field>
        );
      })}
      <FieldError id={errorId} errors={issues} />
    </FieldGroup>
  );
}
