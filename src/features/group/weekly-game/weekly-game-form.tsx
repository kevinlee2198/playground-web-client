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
import { formatCalendarDay } from "@/lib/game-date";
import type { PickedPlace } from "@/lib/place";
import { useForm, useSelector } from "@tanstack/react-form";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useRef } from "react";
import { z } from "zod";
import { DaysField } from "./days-field";
import { daysFrom } from "./days-from";
import { firstDayAfter } from "./first-day-after";
import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

export interface WeeklyGameValues {
  name: string;
  sportType: SportType | null;
  format: SportFormat | undefined;
  rules: Partial<GameRules>;
  hasOtherDays: boolean;
  oldLastDay: string;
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

const ABOUT_THE_DAYS = [
  "oldLastDay",
  "days",
  "everyWeeks",
  "firstDay",
  "hasLastDay",
  "lastDay",
] as const;

interface WeeklyGameFormProps {
  opened: WeeklyGameValues;
  today: string;
  existing?: Pick<OpenedWeeklyGameFragment, "firstDay" | "everyWeeks" | "skipDates">;
  isSaving: boolean;
  isInputRefused: boolean;
  onEdit: () => void;
  onSave: (values: WeeklyGameValues) => void;
  children?: ReactNode;
}

export function WeeklyGameForm({
  opened,
  today,
  existing,
  isSaving,
  isInputRefused,
  onEdit,
  onSave,
  children,
}: WeeklyGameFormProps) {
  const t = useTranslations();
  const dateFormat = useFormatter();
  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: opened,
    validators: { onSubmit: weeklyGameSchema(t) },
    listeners: { onChange: onEdit },
    onSubmit: ({ value }) => onSave(value),
    onSubmitInvalid: () => showFirstComplaint(formRef.current),
  });
  const {
    sportType,
    format,
    hasOtherDays,
    oldLastDay,
    everyWeeks,
    firstDay,
    hasLastDay,
    place,
    court,
  } = useSelector(form.store, ({ values }) => values);
  const formats = sportType ? getFormats(sportType) : [];
  const keepsDays = existing && !hasOtherDays;
  const losesSkipDates = existing?.skipDates.some((date) => date >= firstDay);

  function suggestPlaces(format: SportFormat | undefined) {
    if (existing || form.getFieldMeta("places")?.isDirty) return;
    form.setFieldValue("places", getPlacesAtFirst(format), { dontUpdateMeta: true });
  }

  function suggestFirstDay() {
    if (!existing || form.getFieldMeta("firstDay")?.isDirty) return;
    const { oldLastDay, everyWeeks } = form.state.values;
    form.setFieldValue("firstDay", firstDayAfter(oldLastDay, existing, everyWeeks), {
      dontUpdateMeta: true,
    });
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

      {existing ? null : (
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
            {keepsDays && format && format !== opened.format
              ? t("groups.weekly.change.teamsKeepFormat")
              : null}
          </Consequence>
        </div>
      ) : null}

      {existing ? (
        <div>
          <div className="space-y-6">
            <form.Field
              name="hasOtherDays"
              listeners={{
                onChange: ({ value }) => {
                  if (!value) ABOUT_THE_DAYS.forEach(form.resetField);
                },
              }}
            >
              {(field) => (
                <FormSwitchField
                  field={field}
                  label={t("groups.weekly.otherDays.action")}
                  readOnly={isSaving}
                />
              )}
            </form.Field>
            {hasOtherDays ? (
              <form.Field name="oldLastDay" listeners={{ onChange: suggestFirstDay }}>
                {(field) => (
                  <FormDayField
                    field={field}
                    label={t("groups.weekly.otherDays.oldLastDay")}
                    required
                    readOnly={isSaving}
                    range={daysFrom(today)}
                  />
                )}
              </form.Field>
            ) : null}
          </div>
          <Consequence>
            {hasOtherDays
              ? `${t("groups.weekly.otherDays.description", {
                  day: formatCalendarDay(dateFormat, oldLastDay),
                })} ${t("groups.weekly.end.laterGames")}`
              : null}
          </Consequence>
        </div>
      ) : null}

      {keepsDays ? null : (
        <>
          <form.Field name="days">
            {(field) => <DaysField field={field} readOnly={isSaving} />}
          </form.Field>

          <form.Field name="everyWeeks" listeners={{ onChange: suggestFirstDay }}>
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

          <div>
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
            <Consequence>
              {[
                everyWeeks > 1 ? t("groups.weekly.form.weeksCount") : null,
                losesSkipDates ? t("groups.weekly.otherDays.skipDates") : null,
              ]
                .filter(Boolean)
                .join(" ")}
            </Consequence>
          </div>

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
        onPlaceChange={(changed) => {
          form.setFieldValue("place", changed);
          onEdit();
        }}
        onCourtChange={(changed) => {
          form.setFieldValue("court", changed);
          onEdit();
        }}
        readOnly={isSaving}
      />

      {hasOtherDays ? null : children}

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
