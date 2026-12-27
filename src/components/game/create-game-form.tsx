"use client";

import { createGame } from "@/app/[locale]/game/actions";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  FormComboboxField,
  FormDateTimeField,
} from "@/components/ui/form-field";
import {
  BasketballFormat,
  FootballFormat,
  GameVisibility,
  PickleballFormat,
  SoccerFormat,
  SportType,
  StatEntryMode,
  TennisFormat,
  VolleyballFormat,
} from "@/graphql/enums.generated";
import type { CreateGameInput, GameSportInput } from "@/graphql/inputs.generated";
import { useChange } from "@/hooks/use-change";
import { deviceTimeZone } from "@/hooks/use-viewer-time-zone";
import { useRouter } from "@/i18n/navigation";
import { getFormats, type SportFormat } from "@/lib/constants";
import { localDateTimeIn } from "@/lib/game-date";
import { type GameRules, getRules } from "@/lib/game-rules";
import type { LocationValue } from "@/lib/types/location";
import { useForm, useSelector } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { z } from "zod";
import { createGameFormSchema, showFirstComplaint } from "./game-form-fields";
import { GameRuleField, GameRulesSection } from "./game-rule-fields";
import { StatEntryModeRadioGroup } from "./stat-entry-mode-radio-group";
import { VisibilityRadioGroup } from "./visibility-radio-group";

const sportTypeOptions = Object.values(SportType);

interface CreateGameFormProps {
  startDate: Date;
}

function sportInput(
  sportType: SportType,
  format: SportFormat | undefined,
  rules: Partial<GameRules>,
): GameSportInput {
  switch (sportType) {
    case SportType.BASEBALL:
      return { baseball: rules };
    case SportType.BASKETBALL:
      return { basketball: { format: z.enum(BasketballFormat).parse(format), ...rules } };
    case SportType.FOOTBALL:
      return { football: { format: z.enum(FootballFormat).parse(format), ...rules } };
    case SportType.PICKLEBALL:
      return { pickleball: { format: z.enum(PickleballFormat).parse(format), ...rules } };
    case SportType.TENNIS:
      return { tennis: { format: z.enum(TennisFormat).parse(format), ...rules } };
    case SportType.VOLLEYBALL:
      return { volleyball: { format: z.enum(VolleyballFormat).parse(format), ...rules } };
    case SportType.SOCCER:
      return { soccer: { format: z.enum(SoccerFormat).parse(format), ...rules } };
  }
}

export function CreateGameForm({ startDate }: CreateGameFormProps) {
  const t = useTranslations();
  const router = useRouter();
  const [isPending, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [areRulesOpen, setAreRulesOpen] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: {
      sportType: undefined as unknown as SportType,
      format: undefined as SportFormat | undefined,
      localStart: localDateTimeIn(startDate, deviceTimeZone()),
      rules: {} as Partial<GameRules>,
      location: undefined as LocationValue | undefined,
      visibility: GameVisibility.PUBLIC as GameVisibility,
      statEntryMode: StatEntryMode.OPEN as StatEntryMode,
    },
    validators: { onSubmit: createGameFormSchema(t) },
    onSubmit: ({ value }) => {
      const input: CreateGameInput = {
        requestId,
        localStart: value.localStart,
        timeZone: deviceTimeZone(),
        visibility: value.visibility,
        statEntryMode: value.statEntryMode,
        location: value.location && {
          address: value.location.address,
          coordinates: value.location.coordinates,
        },
        sport: sportInput(value.sportType, value.format, value.rules),
      };

      send((owner) => createGame(owner, input), {
        worked: ({ game }) => router.push(`/game/${game.id}`),
      });
    },
    onSubmitInvalid: () =>
      showFirstComplaint(formRef.current, () => setAreRulesOpen(true)),
  });

  const selectedSportType = useSelector(form.store, (s) => s.values.sportType);

  const availableFormats =
    selectedSportType && selectedSportType in SportType
      ? getFormats(selectedSportType)
      : [];
  const rules = getRules(selectedSportType);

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
            form.setFieldValue("format", undefined);
            for (const rule of Object.keys(form.state.values.rules) as (keyof GameRules)[]) {
              form.setFieldValue(`rules.${rule}`, undefined);
            }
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

      <form.Field name="localStart">
        {(field) => (
          <FormDateTimeField
            field={field}
            label={t("game.form.startDate")}
            timeLabel={t("game.form.startTime")}
            required
            disabled={isPending}
          />
        )}
      </form.Field>

      <form.Field name="visibility">
        {(field) => (
          <VisibilityRadioGroup
            value={field.state.value}
            onChange={field.handleChange}
            disabled={isPending}
          />
        )}
      </form.Field>

      <form.Field name="statEntryMode">
        {(field) => (
          <StatEntryModeRadioGroup
            value={field.state.value}
            onChange={field.handleChange}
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

      {rules.length > 0 && (
        <GameRulesSection open={areRulesOpen} onOpenChange={setAreRulesOpen}>
          {rules.map((rule) => (
            <form.Field key={rule.name} name={`rules.${rule.name}`}>
              {(field) => <GameRuleField field={field} rule={rule} disabled={isPending} />}
            </form.Field>
          ))}
        </GameRulesSection>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("common.pending.saving") : t("game.actions.create")}
        </Button>
      </div>
    </form>
  );
}
