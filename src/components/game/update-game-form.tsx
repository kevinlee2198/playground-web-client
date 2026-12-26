"use client";

import { updateGame } from "@/app/[locale]/game/actions";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  FormDateTimeField,
} from "@/components/ui/form-field";
import { TypographyMuted } from "@/components/ui/typography";
import type { useChange } from "@/hooks/use-change";
import { type GameRules, getRules, rulesOf } from "@/lib/game-rules";
import { locationToValue } from "@/lib/location-utils";
import {
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { LocationFieldsFragment } from "@/graphql/location.generated";
import type { GameUpdate } from "@/app/[locale]/game/update-schemas";
import type { LocationValue } from "@/lib/types/location";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { scrollToComplaint, showFirstComplaint, updateGameFormSchema } from "./game-form-fields";
import { GameRuleField, GameRulesSection } from "./game-rule-fields";
import { StatEntryModeRadioGroup } from "./stat-entry-mode-radio-group";
import { VisibilityRadioGroup } from "./visibility-radio-group";

interface UpdateGameFormProps {
  change: ReturnType<typeof useChange>;
  gameId: string;
  isStartEditable: boolean;
  currentStartDate: string;
  metadata: GameMetadataFragment;
  sportType: SportType;
  currentLocation?: LocationFieldsFragment | null;
  currentVisibility: GameVisibility;
  currentStatEntryMode: StatEntryMode;
  onSuccess?: () => void;
}

function buildDefaultValues(
  currentStartDate: string,
  metadata: GameMetadataFragment,
  currentVisibility: GameVisibility,
  currentStatEntryMode: StatEntryMode,
  currentLocation?: LocationFieldsFragment | null,
) {
  return {
    startDate: new Date(currentStartDate),
    rules: rulesOf(metadata),
    location: (currentLocation
      ? locationToValue(currentLocation)
      : null) as LocationValue | null,
    visibility: currentVisibility,
    statEntryMode: currentStatEntryMode,
  };
}

type GameValues = ReturnType<typeof buildDefaultValues>;
type Changed<Values> = {
  [Name in keyof Values]?:
    | Values[Name]
    | (undefined extends Values[Name] ? null : never);
};

function isSame(opened: unknown, value: unknown) {
  return opened instanceof Date && value instanceof Date
    ? opened.getTime() === value.getTime()
    : (opened ?? null) === (value ?? null);
}

function changedValues<Values extends object>(opened: Values, value: Values): Changed<Values> {
  const names = Object.keys(value) as (keyof Values)[];
  return Object.fromEntries(
    names
      .filter((name) => !isSame(opened[name], value[name]))
      .map((name) => [name, value[name] ?? null]),
  ) as Changed<Values>;
}

function changedInput(
  gameId: string,
  sportType: SportType,
  opened: GameValues,
  value: GameValues,
): GameUpdate | null {
  const { rules: openedRules, ...openedGame } = opened;
  const { rules, ...game } = value;
  const changedGame = changedValues(openedGame, game);
  const changedRules = changedValues(openedRules, rules);
  const areRulesChanged = Object.keys(changedRules).length > 0;
  if (!areRulesChanged && Object.keys(changedGame).length === 0) return null;

  const { startDate, location, visibility, statEntryMode } = changedGame;
  return {
    id: gameId,
    startDate: startDate?.toISOString(),
    location: location && {
      address: location.address,
      coordinates: location.coordinates,
    },
    visibility,
    statEntryMode,
    metadata: areRulesChanged ? metadataInput(sportType, changedRules) : undefined,
  };
}

function metadataInput(
  sportType: SportType,
  rules: Partial<GameRules>,
): GameUpdate["metadata"] {
  switch (sportType) {
    case SportType.BASEBALL:
      return { baseball: rules };
    case SportType.BASKETBALL:
      return { basketball: rules };
    case SportType.FOOTBALL:
      return { football: rules };
    case SportType.PICKLEBALL:
      return { pickleball: rules };
    case SportType.TENNIS:
      return { tennis: rules };
    case SportType.VOLLEYBALL:
      return { volleyball: rules };
    default:
      sportType satisfies never;
  }
}

export function UpdateGameForm({
  change: [isPending, send],
  gameId,
  isStartEditable,
  currentStartDate,
  metadata,
  sportType,
  currentLocation,
  currentVisibility,
  currentStatEntryMode,
  onSuccess,
}: UpdateGameFormProps) {
  const t = useTranslations();
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [areRulesOpen, setAreRulesOpen] = useState(false);
  const [opened] = useState(() =>
    buildDefaultValues(
      currentStartDate,
      metadata,
      currentVisibility,
      currentStatEntryMode,
      currentLocation,
    ),
  );

  const rules = getRules(sportType);

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: opened,
    validators: { onSubmit: updateGameFormSchema(t, sportType, opened.rules) },
    onSubmit: ({ value }) => {
      setIsInputRefused(false);

      const input = changedInput(gameId, sportType, opened, value);
      if (!input) {
        onSuccess?.();
        return;
      }

      send((owner) => updateGame(owner, input), {
        worked: onSuccess,
        input: () => setIsInputRefused(true),
      });
    },
    onSubmitInvalid: () =>
      showFirstComplaint(formRef.current, () => setAreRulesOpen(true)),
  });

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
      {isStartEditable && (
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
      )}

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
              value={field.state.value}
              onSelect={(loc) => field.handleChange(loc)}
              onClear={() => field.handleChange(null)}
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

      {isInputRefused && (
        <div
          ref={scrollToComplaint}
          role="alert"
          className="rounded-md border border-destructive bg-destructive/10 p-3"
        >
          <TypographyMuted className="text-destructive">
            {t("game.errors.checkGame")}
          </TypographyMuted>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("common.pending.saving") : t("common.actions.save")}
        </Button>
      </div>
    </form>
  );
}
