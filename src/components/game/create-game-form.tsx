"use client";

import { createGame } from "@/app/[locale]/game/actions";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  FormComboboxField,
  FormDateTimeField,
  FormSwitchField,
  FormTextField,
  toFieldErrors,
} from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type BasketballFormat,
  type FootballFormat,
  GameVisibility,
  type PickleballFormat,
  PickleballScoringType,
  SportType,
  StatEntryMode,
  type TennisFormat,
  type VolleyballFormat,
} from "@/graphql/enums.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { useRouter } from "@/i18n/navigation";
import { getFormats, type SportFormat } from "@/lib/constants";
import type { LocationValue } from "@/lib/types/location";
import { useForm, useSelector } from "@tanstack/react-form";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { createGameFormSchema, showFirstComplaint } from "./game-form-fields";
import { StatEntryModeRadioGroup } from "./stat-entry-mode-radio-group";
import { VisibilityRadioGroup } from "./visibility-radio-group";

const sportTypeOptions = Object.values(SportType);

const sportSettings = [
  "periods",
  "bestOf",
  "tiebreakFinalSet",
  "pointsPerGame",
  "winByTwo",
  "scoringType",
  "innings",
  "pointsPerSet",
  "pointsPerFinalSet",
] as const;

export function CreateGameForm() {
  const t = useTranslations();
  const router = useRouter();
  const [isPending, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [areOptionsOpen, setAreOptionsOpen] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: {
      sportType: undefined as unknown as SportType,
      format: undefined as unknown as SportFormat,
      startDate: new Date(),
      periods: undefined as number | undefined,
      bestOf: undefined as number | undefined,
      tiebreakFinalSet: undefined as boolean | undefined,
      pointsPerGame: undefined as number | undefined,
      winByTwo: undefined as boolean | undefined,
      scoringType: undefined as PickleballScoringType | undefined,
      innings: undefined as number | undefined,
      pointsPerSet: undefined as number | undefined,
      pointsPerFinalSet: undefined as number | undefined,
      location: undefined as LocationValue | undefined,
      visibility: GameVisibility.PUBLIC as GameVisibility,
      statEntryMode: StatEntryMode.OPEN as StatEntryMode,
    },
    validators: { onSubmit: createGameFormSchema(t) },
    onSubmit: ({ value }) => {
      const sportType = value.sportType;

      const common = {
        requestId,
        startDate: value.startDate.toISOString(),
        visibility: value.visibility,
        statEntryMode: value.statEntryMode,
        location: value.location && {
          address: value.location.address,
          coordinates: value.location.coordinates,
        },
      };

      let input: CreateGameInput;

      if (sportType === SportType.BASEBALL) {
        input = { baseball: { ...common, metadata: { innings: value.innings } } };
      } else if (sportType === SportType.BASKETBALL) {
        input = {
          basketball: {
            ...common,
            metadata: {
              format: value.format as BasketballFormat,
              periods: value.periods,
            },
          },
        };
      } else if (sportType === SportType.FOOTBALL) {
        input = {
          football: {
            ...common,
            metadata: {
              format: value.format as FootballFormat,
              periods: value.periods,
            },
          },
        };
      } else if (sportType === SportType.PICKLEBALL) {
        input = {
          pickleball: {
            ...common,
            metadata: {
              format: value.format as PickleballFormat,
              bestOf: value.bestOf,
              pointsPerGame: value.pointsPerGame,
              winByTwo: value.winByTwo,
              scoringType: value.scoringType,
            },
          },
        };
      } else if (sportType === SportType.VOLLEYBALL) {
        input = {
          volleyball: {
            ...common,
            metadata: {
              format: value.format as VolleyballFormat,
              bestOf: value.bestOf,
              pointsPerSet: value.pointsPerSet,
              pointsPerFinalSet: value.pointsPerFinalSet,
              winByTwo: value.winByTwo,
            },
          },
        };
      } else {
        input = {
          tennis: {
            ...common,
            metadata: {
              format: value.format as TennisFormat,
              bestOf: value.bestOf,
              tiebreakFinalSet: value.tiebreakFinalSet,
            },
          },
        };
      }

      send((owner) => createGame(owner, input), {
        worked: ({ game }) => router.push(`/game/${game.id}`),
      });
    },
    onSubmitInvalid: () =>
      showFirstComplaint(formRef.current, () => setAreOptionsOpen(true)),
  });

  const selectedSportType = useSelector(form.store, (s) => s.values.sportType);

  const availableFormats =
    selectedSportType && selectedSportType in SportType
      ? getFormats(selectedSportType)
      : [];

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field
        name="sportType"
        listeners={{
          onChange: () => {
            form.setFieldValue("format", undefined as unknown as SportFormat);
            for (const setting of sportSettings) form.setFieldValue(setting, undefined);
          },
        }}
      >
        {(field) => (
          <FormComboboxField
            field={field}
            label={t("game.form.sportType")}
            required
            disabled={isPending}
            placeholder={t("game.form.selectSport")}
            options={sportTypeOptions.map((sport) => ({
              value: sport,
              label: t(`sports.${sport}`),
            }))}
          />
        )}
      </form.Field>

      {availableFormats.length > 0 && (
        <form.Field name="format">
          {(field) => (
            <FormComboboxField
              field={field}
              label={t("game.form.sportFormat")}
              required
              disabled={isPending || !selectedSportType}
              placeholder={t("game.form.selectFormat")}
              options={availableFormats.map((fmt) => ({
                value: fmt,
                label: t(`sportFormats.${fmt}`),
              }))}
            />
          )}
        </form.Field>
      )}

      <form.Field name="startDate">
        {(field) => (
          <FormDateTimeField
            field={field}
            label={t("game.form.startDate")}
            timeLabel={t("game.form.startTime")}
            required
            disabled={isPending}
            placeholder={t("game.form.selectDate")}
          />
        )}
      </form.Field>

      <form.Field name="visibility">
        {(field) => (
          <VisibilityRadioGroup
            value={field.state.value}
            onChange={field.handleChange}
            onBlur={field.handleBlur}
            disabled={isPending}
          />
        )}
      </form.Field>

      <form.Field name="statEntryMode">
        {(field) => (
          <StatEntryModeRadioGroup
            value={field.state.value}
            onChange={field.handleChange}
            onBlur={field.handleBlur}
            disabled={isPending}
          />
        )}
      </form.Field>

      <form.Field name="location">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="location">
              {t("game.form.location")}
            </FieldLabel>
            <LocationAutocomplete
              value={field.state.value ?? null}
              onSelect={(loc) => field.handleChange(loc)}
              onClear={() => field.handleChange(undefined)}
              disabled={isPending}
            />
          </Field>
        )}
      </form.Field>

      {selectedSportType && (
        <Collapsible open={areOptionsOpen} onOpenChange={setAreOptionsOpen}>
          <CollapsibleTrigger
            render={<Button variant="link" type="button" className="px-0" />}
          >
            {t("game.form.advancedOptions")}
            <ChevronDown className="ml-1 h-4 w-4" />
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className="space-y-4 pt-2">
            {(selectedSportType === SportType.BASKETBALL ||
              selectedSportType === SportType.FOOTBALL) && (
              <form.Field name="periods">
                {(field) => (
                  <FormTextField
                    field={field}
                    label={t("game.form.periods")}
                    type="number"
                    disabled={isPending}
                    placeholder="4"
                  />
                )}
              </form.Field>
            )}

            {selectedSportType === SportType.TENNIS && (
              <>
                <form.Field name="bestOf">
                  {(field) => (
                    <Field
                      data-invalid={
                        field.state.meta.isTouched &&
                        field.state.meta.errors.length > 0
                          ? true
                          : undefined
                      }
                    >
                      <FieldLabel htmlFor={field.name}>
                        {t("game.form.bestOf")}
                      </FieldLabel>
                      <Select
                        value={field.state.value?.toString() ?? null}
                        onValueChange={(v) => {
                          field.handleChange(Number(v));
                          field.handleBlur();
                        }}
                        disabled={isPending}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={t("game.form.bestOfPlaceholder")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="3">3</SelectItem>
                          <SelectItem value="5">5</SelectItem>
                        </SelectContent>
                      </Select>
                      {field.state.meta.isTouched && (
                        <FieldError
                          errors={toFieldErrors(field.state.meta.errors)}
                        />
                      )}
                    </Field>
                  )}
                </form.Field>
                <form.Field name="tiebreakFinalSet">
                  {(field) => (
                    <FormSwitchField
                      field={field}
                      label={t("game.form.tiebreakFinalSet")}
                      disabled={isPending}
                    />
                  )}
                </form.Field>
              </>
            )}

            {selectedSportType === SportType.PICKLEBALL && (
              <>
                <form.Field name="bestOf">
                  {(field) => (
                    <Field
                      data-invalid={
                        field.state.meta.isTouched &&
                        field.state.meta.errors.length > 0
                          ? true
                          : undefined
                      }
                    >
                      <FieldLabel htmlFor={field.name}>
                        {t("game.form.bestOf")}
                      </FieldLabel>
                      <Select
                        value={field.state.value?.toString() ?? null}
                        onValueChange={(v) => {
                          field.handleChange(Number(v));
                          field.handleBlur();
                        }}
                        disabled={isPending}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={t("game.form.bestOfPlaceholder")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">1</SelectItem>
                          <SelectItem value="3">3</SelectItem>
                          <SelectItem value="5">5</SelectItem>
                        </SelectContent>
                      </Select>
                      {field.state.meta.isTouched && (
                        <FieldError
                          errors={toFieldErrors(field.state.meta.errors)}
                        />
                      )}
                    </Field>
                  )}
                </form.Field>
                <form.Field name="pointsPerGame">
                  {(field) => (
                    <Field
                      data-invalid={
                        field.state.meta.isTouched &&
                        field.state.meta.errors.length > 0
                          ? true
                          : undefined
                      }
                    >
                      <FieldLabel htmlFor={field.name}>
                        {t("game.form.pointsPerGame")}
                      </FieldLabel>
                      <Select
                        value={field.state.value?.toString() ?? null}
                        onValueChange={(v) => {
                          field.handleChange(Number(v));
                          field.handleBlur();
                        }}
                        disabled={isPending}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={t("game.form.pointsPerGamePlaceholder")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="11">11</SelectItem>
                          <SelectItem value="15">15</SelectItem>
                          <SelectItem value="21">21</SelectItem>
                        </SelectContent>
                      </Select>
                      {field.state.meta.isTouched && (
                        <FieldError
                          errors={toFieldErrors(field.state.meta.errors)}
                        />
                      )}
                    </Field>
                  )}
                </form.Field>
                <form.Field name="scoringType">
                  {(field) => (
                    <Field
                      data-invalid={
                        field.state.meta.isTouched &&
                        field.state.meta.errors.length > 0
                          ? true
                          : undefined
                      }
                    >
                      <FieldLabel htmlFor={field.name}>
                        {t("game.form.scoringType")}
                      </FieldLabel>
                      <Select
                        value={field.state.value ?? null}
                        onValueChange={(v) => {
                          field.handleChange(v as PickleballScoringType);
                          field.handleBlur();
                        }}
                        disabled={isPending}
                        items={[
                          { value: PickleballScoringType.RALLY, label: t("game.metadata.scoringType.RALLY") },
                          { value: PickleballScoringType.SIDE_OUT, label: t("game.metadata.scoringType.SIDE_OUT") },
                        ]}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={t("game.form.selectScoringType")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={PickleballScoringType.RALLY}>
                            {t("game.metadata.scoringType.RALLY")}
                          </SelectItem>
                          <SelectItem value={PickleballScoringType.SIDE_OUT}>
                            {t("game.metadata.scoringType.SIDE_OUT")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {field.state.meta.isTouched && (
                        <FieldError
                          errors={toFieldErrors(field.state.meta.errors)}
                        />
                      )}
                    </Field>
                  )}
                </form.Field>
                <form.Field name="winByTwo">
                  {(field) => (
                    <FormSwitchField
                      field={field}
                      label={t("game.form.winByTwo")}
                      disabled={isPending}
                    />
                  )}
                </form.Field>
              </>
            )}

            {selectedSportType === SportType.VOLLEYBALL && (
              <>
                <form.Field name="bestOf">
                  {(field) => (
                    <Field
                      data-invalid={
                        field.state.meta.isTouched &&
                        field.state.meta.errors.length > 0
                          ? true
                          : undefined
                      }
                    >
                      <FieldLabel htmlFor={field.name}>
                        {t("game.form.bestOf")}
                      </FieldLabel>
                      <Select
                        value={field.state.value?.toString() ?? null}
                        onValueChange={(v) => {
                          field.handleChange(Number(v));
                          field.handleBlur();
                        }}
                        disabled={isPending}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={t("game.form.bestOfPlaceholder")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="3">3</SelectItem>
                          <SelectItem value="5">5</SelectItem>
                        </SelectContent>
                      </Select>
                      {field.state.meta.isTouched && (
                        <FieldError
                          errors={toFieldErrors(field.state.meta.errors)}
                        />
                      )}
                    </Field>
                  )}
                </form.Field>
                <form.Field name="pointsPerSet">
                  {(field) => (
                    <FormTextField
                      field={field}
                      label={t("game.form.pointsPerSet")}
                      type="number"
                      disabled={isPending}
                      placeholder={t("game.form.pointsPerSetPlaceholder")}
                    />
                  )}
                </form.Field>
                <form.Field name="pointsPerFinalSet">
                  {(field) => (
                    <FormTextField
                      field={field}
                      label={t("game.form.pointsPerFinalSet")}
                      type="number"
                      disabled={isPending}
                      placeholder={t("game.form.pointsPerFinalSetPlaceholder")}
                    />
                  )}
                </form.Field>
                <form.Field name="winByTwo">
                  {(field) => (
                    <FormSwitchField
                      field={field}
                      label={t("game.form.winByTwo")}
                      disabled={isPending}
                    />
                  )}
                </form.Field>
              </>
            )}

            {selectedSportType === SportType.BASEBALL && (
              <form.Field name="innings">
                {(field) => (
                  <FormTextField
                    field={field}
                    label={t("game.form.innings")}
                    type="number"
                    disabled={isPending}
                    placeholder={t("game.form.inningsPlaceholder")}
                  />
                )}
              </form.Field>
            )}
          </CollapsibleContent>
        </Collapsible>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("common.pending.saving") : t("game.actions.create")}
        </Button>
      </div>
    </form>
  );
}
