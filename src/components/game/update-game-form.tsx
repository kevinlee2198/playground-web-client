"use client";

import { updateGame } from "@/app/[locale]/game/actions";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  FormDateTimeField,
  FormSwitchField,
  FormTextField,
  selectedOptionValue,
  toFieldErrors,
} from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TypographyMuted } from "@/components/ui/typography";
import type { useChange } from "@/hooks/use-change";
import { isKnownSport } from "@/lib/constants";
import { locationToValue } from "@/lib/location-utils";
import {
  GameVisibility,
  PickleballScoringType,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { LocationFieldsFragment } from "@/graphql/location.generated";
import type { GameUpdate } from "@/app/[locale]/game/update-schemas";
import type { LocationValue } from "@/lib/types/location";
import { useForm } from "@tanstack/react-form";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { scrollToComplaint, showFirstComplaint, updateGameFormSchema } from "./game-form-fields";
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
  const isBaseball = metadata.__typename === "BaseballGameMetadata";
  const hasPeriods =
    metadata.__typename === "BasketballGameMetadata" ||
    metadata.__typename === "FootballGameMetadata";

  const isTennis = metadata.__typename === "TennisGameMetadata";
  const isPickleball = metadata.__typename === "PickleballGameMetadata";
  const isVolleyball = metadata.__typename === "VolleyballGameMetadata";

  let bestOf: number | undefined;
  if (isTennis) {
    bestOf = metadata.tennisBestOf || undefined;
  } else if (isPickleball) {
    bestOf = metadata.pickleballBestOf ?? undefined;
  } else if (isVolleyball) {
    bestOf = metadata.volleyballBestOf ?? undefined;
  }

  return {
    startDate: new Date(currentStartDate),
    periods: hasPeriods
      ? (metadata.periods ?? undefined)
      : (undefined as number | undefined),
    bestOf,
    tiebreakFinalSet: isTennis
      ? (metadata.tiebreakFinalSet ?? undefined)
      : (undefined as boolean | undefined),
    pointsPerGame: isPickleball
      ? (metadata.pointsPerGame ?? undefined)
      : (undefined as number | undefined),
    winByTwo: isPickleball || isVolleyball
      ? (metadata.winByTwo ?? undefined)
      : (undefined as boolean | undefined),
    scoringType: isPickleball
      ? (metadata.scoringType ?? undefined)
      : (undefined as PickleballScoringType | undefined),
    innings: isBaseball ? (metadata.innings ?? undefined) : (undefined as number | undefined),
    pointsPerSet: isVolleyball
      ? (metadata.pointsPerSet ?? undefined)
      : (undefined as number | undefined),
    pointsPerFinalSet: isVolleyball
      ? (metadata.pointsPerFinalSet ?? undefined)
      : (undefined as number | undefined),
    location: (currentLocation
      ? locationToValue(currentLocation)
      : null) as LocationValue | null,
    visibility: currentVisibility,
    statEntryMode: currentStatEntryMode,
  };
}

type GameValues = ReturnType<typeof buildDefaultValues>;
type ChangedValues = {
  [Name in keyof GameValues]?:
    | GameValues[Name]
    | (undefined extends GameValues[Name] ? null : never);
};

function changedValues(opened: GameValues, value: GameValues): ChangedValues {
  const names = Object.keys(value) as (keyof GameValues)[];
  return Object.fromEntries(
    names
      .filter((name) =>
        name === "startDate"
          ? value.startDate.getTime() !== opened.startDate.getTime()
          : value[name] !== opened[name],
      )
      .map((name) => [name, value[name] ?? null]),
  );
}

function changedInput(
  gameId: string,
  sportType: SportType,
  opened: GameValues,
  value: GameValues,
): GameUpdate | null {
  const changed = changedValues(opened, value);
  if (Object.keys(changed).length === 0) return null;

  const { startDate, location, visibility, statEntryMode, ...settings } = changed;
  return {
    id: gameId,
    startDate: startDate?.toISOString(),
    location: location && {
      address: location.address,
      coordinates: location.coordinates,
    },
    visibility,
    statEntryMode,
    metadata:
      Object.keys(settings).length > 0 ? metadataInput(sportType, settings) : undefined,
  };
}

function metadataInput(
  sportType: SportType,
  settings: Omit<ChangedValues, "startDate" | "location" | "visibility" | "statEntryMode">,
): GameUpdate["metadata"] {
  switch (sportType) {
    case SportType.BASEBALL:
      return { baseball: settings };
    case SportType.BASKETBALL:
      return { basketball: settings };
    case SportType.FOOTBALL:
      return { football: settings };
    case SportType.PICKLEBALL:
      return { pickleball: settings };
    case SportType.TENNIS:
      return { tennis: settings };
    case SportType.VOLLEYBALL:
      return { volleyball: settings };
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
  const [areOptionsOpen, setAreOptionsOpen] = useState(false);
  const [opened] = useState(() =>
    buildDefaultValues(
      currentStartDate,
      metadata,
      currentVisibility,
      currentStatEntryMode,
      currentLocation,
    ),
  );

  const scoringTypeOptions = [
    { value: PickleballScoringType.RALLY, label: t("game.metadata.scoringType.RALLY") },
    { value: PickleballScoringType.SIDE_OUT, label: t("game.metadata.scoringType.SIDE_OUT") },
  ];

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: opened,
    validators: { onSubmit: updateGameFormSchema(t) },
    onSubmit: ({ value }) => {
      setIsInputRefused(false);

      const input = changedInput(gameId, sportType, opened, value);
      if (!input) {
        onSuccess?.();
        return;
      }

      send((owner) => updateGame(owner, input), {
        worked: onSuccess,
        input: () => {
          setIsInputRefused(true);
          setAreOptionsOpen(true);
        },
      });
    },
    onSubmitInvalid: () =>
      showFirstComplaint(formRef.current, () => setAreOptionsOpen(true)),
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
              value={field.state.value}
              onSelect={(loc) => field.handleChange(loc)}
              onClear={() => field.handleChange(null)}
              disabled={isPending}
            />
          </Field>
        )}
      </form.Field>

      <Collapsible
        hidden={!isKnownSport(sportType)}
        open={areOptionsOpen}
        onOpenChange={setAreOptionsOpen}
      >
        <CollapsibleTrigger
          render={<Button variant="link" type="button" className="px-0" />}
        >
          {t("game.form.advancedOptions")}
          <ChevronDown className="ml-1 h-4 w-4" />
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="space-y-4 pt-2">
          {(sportType === SportType.BASKETBALL ||
            sportType === SportType.FOOTBALL) && (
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

          {sportType === SportType.TENNIS && (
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

          {sportType === SportType.PICKLEBALL && (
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
                      value={selectedOptionValue(scoringTypeOptions, field.state.value)}
                      onValueChange={(v) => {
                        field.handleChange(v as PickleballScoringType);
                        field.handleBlur();
                      }}
                      disabled={isPending}
                      items={scoringTypeOptions}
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

          {sportType === SportType.VOLLEYBALL && (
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

          {sportType === SportType.BASEBALL && (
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
