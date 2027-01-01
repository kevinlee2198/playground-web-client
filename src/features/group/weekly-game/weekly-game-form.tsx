import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";
import { Button } from "@/components/ui/button";
import { FormDayField, FormSwitchField, FormTextField } from "@/components/ui/form-field";
import {
  Consequence,
  createGameFormSchema,
  FormatField,
  InputRefused,
  PlacesField,
  showFirstComplaint,
  SportField,
} from "@/features/game-page/form/game-form-fields";
import { PlaceFields } from "@/features/game-page/form/place-fields";
import type { GameRules } from "@/features/game/game-rules";
import { type DayOfWeek, GameVisibility, type SportType } from "@/graphql/enums.generated";
import type { Translator } from "@/i18n/translator";
import { getFormats, getPlacesAtFirst, type SportFormat } from "@/lib/constants";
import type { PickedPlace } from "@/lib/place";
import { useForm, useSelector } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { type ReactNode, useRef } from "react";
import { z } from "zod";
import { DaysField } from "./days-field";

const YEARS_AHEAD = 2;

export interface WeeklyGameValues {
  name: string;
  sportType: SportType | null;
  format: SportFormat | undefined;
  rules: Partial<GameRules>;
  days: DayOfWeek[];
  everyWeeks: number;
  firstDay: string;
  hasLastDay: boolean;
  lastDay: string;
  startTime: string;
  durationMinutes: number | undefined;
  places: number | undefined;
  place: PickedPlace | null;
  court: string;
}

function daysFrom(day: string) {
  const earliest = new Date(`${day}T12:00`);
  const latest = new Date(earliest);
  latest.setFullYear(earliest.getFullYear() + YEARS_AHEAD);
  return { earliest, latest };
}

function weeklyGameSchema(t: Translator) {
  const wholeNumber = t("game.errors.checkPlaces");
  return createGameFormSchema(t).and(
    z
      .object({
        days: z.array(z.string()).min(1, t("groups.weekly.form.chooseDay")),
        firstDay: z.string(),
        hasLastDay: z.boolean(),
        lastDay: z.string(),
        startTime: z.string().min(1, t("common.errors.required")),
        durationMinutes: z.int(wholeNumber).min(1, wholeNumber),
      })
      .refine(({ firstDay, hasLastDay, lastDay }) => !hasLastDay || firstDay <= lastDay, {
        error: t("groups.weekly.form.lastBeforeFirst"),
        path: ["lastDay"],
        when: () => true,
      }),
  );
}

interface WeeklyGameFormProps {
  opened: WeeklyGameValues;
  today: string;
  isChange?: boolean;
  isSaving: boolean;
  isInputRefused?: boolean;
  onSave: (values: WeeklyGameValues) => void;
  children?: ReactNode;
}

export function WeeklyGameForm({
  opened,
  today,
  isChange = false,
  isSaving,
  isInputRefused = false,
  onSave,
  children,
}: WeeklyGameFormProps) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: opened,
    validators: { onSubmit: weeklyGameSchema(t) },
    onSubmit: ({ value }) => onSave(value),
    onSubmitInvalid: () => showFirstComplaint(formRef.current),
  });
  const { sportType, format, firstDay, hasLastDay, place, court } = useSelector(
    form.store,
    ({ values }) => values,
  );
  const formats = sportType ? getFormats(sportType) : [];
  const isFilledIn = opened.days.length > 0;

  function suggestPlaces(format: SportFormat | undefined) {
    if (isFilledIn || form.getFieldMeta("places")?.isDirty) return;
    form.setFieldValue("places", getPlacesAtFirst(format), { dontUpdateMeta: true });
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-6"
    >
      <form.Field name="name">
        {(field) => (
          <FormTextField
            field={field}
            label={t("game.answers.bring.name")}
            readOnly={isSaving}
            autoComplete="off"
          />
        )}
      </form.Field>

      {isChange ? null : (
        <form.Field
          name="sportType"
          listeners={{
            onChange: () => {
              form.setFieldValue("format", undefined);
              form.setFieldValue("rules", {});
              suggestPlaces(undefined);
            },
          }}
        >
          {(field) => <SportField field={field} readOnly={isSaving} />}
        </form.Field>
      )}

      {formats.length > 0 ? (
        <div>
          <form.Field name="format" listeners={{ onChange: ({ value }) => suggestPlaces(value) }}>
            {(field) => <FormatField field={field} formats={formats} readOnly={isSaving} />}
          </form.Field>
          <Consequence>
            {isChange && format && format !== opened.format
              ? t("groups.weekly.change.teamsKeepFormat")
              : null}
          </Consequence>
        </div>
      ) : null}

      {isChange ? null : (
        <>
          <form.Field name="days">
            {(field) => <DaysField field={field} readOnly={isSaving} />}
          </form.Field>

          <form.Field name="everyWeeks">
            {(field) => (
              <ChoiceCardRadioGroup
                legend={t("groups.weekly.form.howOften")}
                options={[
                  { value: "1", title: t("groups.weekly.form.everyWeek") },
                  { value: "2", title: t("groups.weekly.form.everySecondWeek") },
                ]}
                value={String(field.state.value)}
                onChange={(weeks) => field.handleChange(Number(weeks))}
                disabled={isSaving}
              />
            )}
          </form.Field>

          <form.Field
            name="firstDay"
            listeners={{
              onChange: ({ value }) => {
                if (form.getFieldMeta("lastDay")?.isDirty) return;
                form.setFieldValue("lastDay", value, { dontUpdateMeta: true });
              },
            }}
          >
            {(field) => (
              <FormDayField
                field={field}
                label={t("groups.weekly.form.firstDay")}
                required
                readOnly={isSaving}
                range={daysFrom(today)}
              />
            )}
          </form.Field>

          <form.Field name="hasLastDay">
            {(field) => (
              <FormSwitchField
                field={field}
                label={t("groups.weekly.form.hasLastDay")}
                readOnly={isSaving}
              />
            )}
          </form.Field>

          {hasLastDay ? (
            <form.Field name="lastDay">
              {(field) => (
                <FormDayField
                  field={field}
                  label={t("groups.weekly.form.lastDay")}
                  required
                  readOnly={isSaving}
                  range={daysFrom(firstDay)}
                />
              )}
            </form.Field>
          ) : null}
        </>
      )}

      <form.Field name="startTime">
        {(field) => (
          <FormTextField
            field={field}
            type="time"
            label={t("groups.weekly.form.time")}
            required
            readOnly={isSaving}
          />
        )}
      </form.Field>

      <form.Field name="durationMinutes">
        {(field) => (
          <FormTextField
            field={field}
            type="number"
            label={t("groups.weekly.form.length")}
            required
            readOnly={isSaving}
          />
        )}
      </form.Field>

      <form.Field name="places">
        {(field) => <PlacesField field={field} readOnly={isSaving} />}
      </form.Field>

      <PlaceFields
        place={place}
        court={court}
        visibility={GameVisibility.PRIVATE}
        onPlaceChange={(changed) => form.setFieldValue("place", changed)}
        onCourtChange={(changed) => form.setFieldValue("court", changed)}
        readOnly={isSaving}
      />

      {children}

      {isInputRefused ? (
        <InputRefused>{t("groups.weekly.form.checkDays")}</InputRefused>
      ) : null}

      <div className="flex justify-end pt-2">
        <Button
          type="submit"
          disabled={isSaving}
          focusableWhenDisabled
          className="min-h-11 w-full sm:w-auto"
        >
          {isSaving ? t("common.pending.saving") : t("common.actions.save")}
        </Button>
      </div>
    </form>
  );
}
