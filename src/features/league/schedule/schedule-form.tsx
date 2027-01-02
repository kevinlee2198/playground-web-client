import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { LoadError } from "@/components/playground/load-error";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import {
  errorOf,
  FormDayField,
  FormTextareaField,
  FormTextField,
} from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { TypographyMuted, TypographyP } from "@/components/ui/typography";
import {
  Consequence,
  InputRefused,
  showFirstComplaint,
} from "@/features/game-page/form/game-form-fields";
import { MAX_COURT_LENGTH } from "@/features/game-page/form/place-fields";
import { usePositionNearby } from "@/features/game-page/form/use-position-nearby";
import { daysFrom } from "@/lib/days-from";
import { formatStartAtPlace } from "@/lib/game-date";
import type { PickedPlace } from "@/lib/place";
import { useForm, useSelector, type AnyFieldApi } from "@tanstack/react-form";
import { Plus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useRef } from "react";
import { z } from "zod";
import { distinctCourts, scheduleSize } from "./schedule-size";

const MAX_START_TIMES = 8;
const MAX_COURTS = 12;
const MAX_WEEKS = 20;
const SKIP_DATE = "skipDate";

export interface ScheduleValues {
  firstDate: string;
  startTimes: string[];
  place: PickedPlace | null;
  courts: string;
  weeks: number | undefined;
  skipDate: string;
  skipDates: string[];
}

interface ScheduleFormProps {
  id: string;
  opened: ScheduleValues;
  today: string;
  teamCount: number;
  isLoading: boolean;
  failure: "signIn" | "failed" | null;
  problem: string | null;
  onEdit: () => void;
  onShow: (values: ScheduleValues) => void;
}

export function ScheduleForm({
  id,
  opened,
  today,
  teamCount,
  isLoading,
  failure,
  problem,
  onEdit,
  onShow,
}: ScheduleFormProps) {
  const t = useTranslations();
  const format = useFormatter();
  const { near, look } = usePositionNearby();
  const formRef = useRef<HTMLFormElement>(null);
  const addTimeRef = useRef<HTMLButtonElement>(null);
  const form = useForm({
    defaultValues: opened,
    listeners: { onChange: onEdit },
    onSubmit: ({ value }) => onShow(value),
    onSubmitInvalid: () => showFirstComplaint(formRef.current),
  });
  const values = useSelector(form.store, (state) => state.values);
  const { firstDate, place, skipDate, skipDates } = values;

  const weeksRange = t("common.errors.numberRange", { min: 1, max: MAX_WEEKS });
  const weeksSchema = z.int(weeksRange).min(1, weeksRange).max(MAX_WEEKS, weeksRange);

  function problemWithCourts(typed: string) {
    const courts = distinctCourts(typed);
    if (courts.length > MAX_COURTS) return t("leagues.schedule.tooManyFields", { max: MAX_COURTS });
    const tooLong = courts.find((name) => name.length > MAX_COURT_LENGTH);
    return tooLong && t("leagues.names.tooLong", { name: tooLong, max: MAX_COURT_LENGTH });
  }

  function whatItMeans() {
    const size = scheduleSize(teamCount, values);
    const weeks = weeksSchema.safeParse(values.weeks).data;
    if (size.slots === 0 || weeks === undefined) return null;

    const isOdd = teamCount % 2 === 1;
    const others = teamCount - 1;
    const meets =
      weeks >= (isOdd ? teamCount : others)
        ? t("leagues.schedule.meets.everybody")
        : t(isOdd ? "leagues.schedule.meets.odd" : "leagues.schedule.meets.even", {
            weeks,
            fewer: weeks - 1,
            others,
          });
    return `${t("leagues.schedule.size", size)} ${meets}`;
  }

  return (
    <form
      id={id}
      ref={formRef}
      aria-label={t("leagues.schedule.title")}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="scroll-m-20 space-y-6 outline-none"
    >
      <form.Field name="firstDate">
        {(field) => (
          <FormDayField
            field={field}
            label={t("leagues.schedule.firstEvening")}
            readOnly={isLoading}
            range={daysFrom(today)}
          />
        )}
      </form.Field>

      <form.Field name="startTimes" mode="array">
        {(list) => (
          <FieldSet className="gap-3">
            <FieldLegend variant="label">{t("leagues.schedule.startTimes")}</FieldLegend>
            {list.state.value.map((_, index, { length }) => (
              <form.Field
                key={index}
                name={`startTimes[${index}]`}
                validators={{ onSubmit: z.string().min(1, t("common.errors.required")) }}
              >
                {(field) => (
                  <StartTimeField
                    field={field}
                    label={t("leagues.schedule.startTime", { number: index + 1 })}
                    readOnly={isLoading}
                    onRemove={
                      length > 1
                        ? () => {
                            void list.removeValue(index);
                            addTimeRef.current?.focus();
                          }
                        : undefined
                    }
                  />
                )}
              </form.Field>
            ))}
            <Button
              ref={addTimeRef}
              variant="outline"
              className="min-h-11 self-start"
              disabled={isLoading || list.state.value.length >= MAX_START_TIMES}
              focusableWhenDisabled
              onClick={() => list.pushValue("")}
            >
              <Plus aria-hidden="true" />
              {t("leagues.schedule.addTime")}
            </Button>
          </FieldSet>
        )}
      </form.Field>

      <form.Field
        name="place"
        listeners={{
          onChange: ({ value }) => {
            if (!value) form.setFieldValue("courts", "");
          },
        }}
      >
        {(field) => (
          <Field onFocus={look}>
            <FieldLabel htmlFor="place">{t("leagues.schedule.place")}</FieldLabel>
            <LocationAutocomplete
              id="place"
              allowsTyped
              near={near}
              value={field.state.value}
              onSelect={field.handleChange}
              onClear={() => field.handleChange(null)}
              readOnly={isLoading}
            />
          </Field>
        )}
      </form.Field>

      {place ? (
        <form.Field
          name="courts"
          validators={{ onSubmit: ({ value }) => problemWithCourts(value) }}
        >
          {(field) => (
            <FormTextareaField
              field={field}
              label={t("leagues.schedule.fields")}
              rows={3}
              readOnly={isLoading}
              footer={<TypographyMuted>{t("leagues.schedule.fieldsHint")}</TypographyMuted>}
            />
          )}
        </form.Field>
      ) : null}

      <form.Field name="weeks" validators={{ onSubmit: weeksSchema }}>
        {(field) => (
          <FormTextField
            field={field}
            type="number"
            label={t("leagues.schedule.weeks")}
            readOnly={isLoading}
          />
        )}
      </form.Field>

      <div className="space-y-2">
        <div className="flex items-end gap-2">
          <form.Field name={SKIP_DATE}>
            {(field) => (
              <FormDayField
                field={field}
                label={t("leagues.schedule.noPlayOn")}
                readOnly={isLoading}
                range={daysFrom(firstDate)}
              />
            )}
          </form.Field>
          <Button
            variant="outline"
            disabled={isLoading || !skipDate}
            focusableWhenDisabled
            onClick={() => {
              form.setFieldValue("skipDates", [...new Set([...skipDates, skipDate])].toSorted());
              form.setFieldValue(SKIP_DATE, "");
            }}
          >
            {t("common.actions.add")}
          </Button>
        </div>
        {skipDates.length > 0 ? (
          <ul aria-label={t("leagues.schedule.noPlayOn")} className="space-y-1">
            {skipDates.map((date) => {
              const day = formatStartAtPlace(format, `${date}T00:00`, "day");
              return (
                <li key={date} className="flex min-h-11 items-center justify-between gap-3">
                  <TypographyP>{day}</TypographyP>
                  <RemoveButton
                    name={day}
                    disabled={isLoading}
                    onClick={() => {
                      form.setFieldValue(
                        "skipDates",
                        skipDates.filter((other) => other !== date),
                      );
                      document.getElementById(SKIP_DATE)?.focus();
                    }}
                  />
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="space-y-4">
        <Consequence>{whatItMeans()}</Consequence>
        {problem ? <InputRefused>{problem}</InputRefused> : null}
        {failure ? (
          <LoadError
            headingId={id}
            onRetry={() => void form.handleSubmit()}
            isLoading={isLoading}
            failure={failure}
          />
        ) : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={isLoading}
            focusableWhenDisabled
            className="min-h-11 w-full sm:w-auto"
          >
            {t(isLoading ? "common.pending.loading" : "leagues.schedule.show")}
          </Button>
        </div>
      </div>
    </form>
  );
}

interface StartTimeFieldProps {
  field: AnyFieldApi;
  label: string;
  readOnly: boolean;
  onRemove?: () => void;
}

function StartTimeField({ field, label, readOnly, onRemove }: StartTimeFieldProps) {
  const error = errorOf(field);

  return (
    <Field data-invalid={error.isInvalid}>
      <div className="flex gap-2">
        <Input
          id={field.name}
          name={field.name}
          type="time"
          aria-label={label}
          className="h-11"
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={({ target }) => field.handleChange(target.value)}
          readOnly={readOnly}
          {...error.controlProps}
        />
        {onRemove ? <RemoveButton name={label} disabled={readOnly} onClick={onRemove} /> : null}
      </div>
      {error.sentence}
    </Field>
  );
}

interface RemoveButtonProps {
  name: string;
  disabled: boolean;
  onClick: () => void;
}

function RemoveButton({ name, disabled, onClick }: RemoveButtonProps) {
  const t = useTranslations("common.actions");

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("removePerson", { name })}
      className="-mr-2 min-h-11 min-w-11"
      disabled={disabled}
      onClick={onClick}
    >
      <X aria-hidden="true" />
    </Button>
  );
}
