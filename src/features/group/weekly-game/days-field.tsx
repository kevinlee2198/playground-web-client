import { Checkbox } from "@/components/ui/checkbox";
import { FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { RequiredMark, toFieldErrors } from "@/components/ui/form-field";
import { DayOfWeek } from "@/graphql/enums.generated";
import type { AnyFieldApi } from "@tanstack/react-form";
import { useTranslations } from "next-intl";

interface DaysFieldProps {
  field: AnyFieldApi;
  readOnly: boolean;
}

export function DaysField({ field, readOnly }: DaysFieldProps) {
  const t = useTranslations("groups.weekly");
  const chosen: DayOfWeek[] = field.state.value;
  const { errors } = field.state.meta;
  const isInvalid = errors.length > 0 || undefined;

  return (
    <FieldSet className="gap-3" aria-describedby={isInvalid && "days-error"}>
      <FieldLegend variant="label">
        {t("form.days")}
        <RequiredMark />
      </FieldLegend>
      <div className="flex flex-wrap gap-2">
        {Object.values(DayOfWeek).map((day) => (
          <FieldLabel
            key={day}
            htmlFor={`day-${day}`}
            className="min-h-11 cursor-pointer items-center rounded-md border px-3"
          >
            <Checkbox
              id={`day-${day}`}
              checked={chosen.includes(day)}
              readOnly={readOnly}
              aria-invalid={isInvalid}
              onCheckedChange={(isChosen) =>
                field.handleChange(
                  Object.values(DayOfWeek).filter((other) =>
                    other === day ? isChosen : chosen.includes(other),
                  ),
                )
              }
            />
            {t(`day.${day}`)}
          </FieldLabel>
        ))}
      </div>
      {isInvalid ? <FieldError id="days-error" errors={toFieldErrors(errors)} /> : null}
    </FieldSet>
  );
}
