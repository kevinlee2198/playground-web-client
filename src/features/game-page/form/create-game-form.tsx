"use client";

import { createGame } from "@/features/game-page/actions";
import { Button } from "@/components/ui/button";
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
import type { VenueDetailsFragment } from "@/graphql/place.generated";
import { useChange } from "@/hooks/use-change";
import { deviceTimeZone } from "@/hooks/use-viewer-time-zone";
import { useRouter } from "@/i18n/navigation";
import { getFormats, getPlacesAtFirst, type SportFormat } from "@/lib/constants";
import { localDateTimeIn } from "@/lib/game-date";
import { type PickedPlace, placeInputOf } from "@/lib/place";
import { GameAudience } from "@/features/game/game-audience";
import { type GameRules, getRules } from "@/features/game/game-rules";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { useForm, useSelector } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { z } from "zod";
import { plannedAudience } from "./audience-choices";
import {
  createGameFormSchema,
  InputRefused,
  PlacesField,
  showFirstComplaint,
} from "./game-form-fields";
import { GameRuleField, GameRulesSection } from "./game-rule-fields";
import { GroupField, GroupFieldReadHere } from "./group-field";
import { PlaceFields } from "./place-fields";
import { StatEntryModeRadioGroup } from "./stat-entry-mode-radio-group";
import { VisibilityRadioGroup } from "./visibility-radio-group";

const sportTypeOptions = Object.values(SportType);

interface CreateGameFormProps {
  startDate: Date;
  venue?: VenueDetailsFragment | null;
  groups: GroupToAddToFragment[] | null;
  openedFrom?: GroupToAddToFragment;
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

export function CreateGameForm({
  startDate,
  venue = null,
  groups,
  openedFrom,
}: CreateGameFormProps) {
  const t = useTranslations();
  const router = useRouter();
  const [isPending, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [areRulesOpen, setAreRulesOpen] = useState(false);

  function asReadLast(group: GroupToAddToFragment | null) {
    return groups?.find(({ id }) => id === group?.id) ?? group;
  }

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: {
      sportType: undefined as unknown as SportType,
      format: undefined as SportFormat | undefined,
      localStart: localDateTimeIn(startDate, deviceTimeZone()),
      places: undefined as number | undefined,
      rules: {} as Partial<GameRules>,
      place: (venue && { ...venue, venue }) as PickedPlace | null,
      court: "",
      group: openedFrom ?? null,
      visibility: undefined as GameVisibility | undefined,
      statEntryMode: StatEntryMode.OPEN as StatEntryMode,
    },
    validators: { onSubmit: createGameFormSchema(t) },
    onSubmit: ({ value }) => {
      const { visibility } = plannedAudience(asReadLast(value.group), value.visibility);
      const isOnlyForGroup = value.group && visibility === GameVisibility.PRIVATE;
      const input: CreateGameInput = {
        requestId,
        localStart: value.localStart,
        timeZone: deviceTimeZone(),
        groupId: value.group?.id,
        visibility: isOnlyForGroup ? undefined : visibility,
        statEntryMode: value.statEntryMode,
        place: value.place ? placeInputOf(value.place) : undefined,
        court: value.court || undefined,
        places: value.places,
        sport: sportInput(value.sportType, value.format, value.rules),
      };

      setIsInputRefused(false);
      send((owner) => createGame(owner, input), {
        worked: ({ game }) => router.push(`/game/${game.id}`),
        input: () => setIsInputRefused(true),
      });
    },
    onSubmitInvalid: () =>
      showFirstComplaint(formRef.current, () => setAreRulesOpen(true)),
  });

  const selectedSportType = useSelector(form.store, (s) => s.values.sportType);
  const selectedGroup = useSelector(form.store, (s) => s.values.group);
  const pickedVisibility = useSelector(form.store, (s) => s.values.visibility);
  const { home, choices, visibility } = plannedAudience(
    asReadLast(selectedGroup),
    pickedVisibility,
  );

  const availableFormats =
    selectedSportType && selectedSportType in SportType
      ? getFormats(selectedSportType)
      : [];
  const rules = getRules(selectedSportType);

  function suggestPlaces(format: SportFormat | undefined) {
    if (form.getFieldMeta("places")?.isDirty) return;
    form.setFieldValue("places", getPlacesAtFirst(format), { dontUpdateMeta: true });
  }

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
            suggestPlaces(undefined);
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
            readOnly={isPending}
            placeholder={t("game.form.selectSport")}
            options={sportTypeOptions.map((sport) => ({
              value: sport,
              label: t(`sports.${sport}`),
            }))}
          />
        )}
      </form.Field>

      {availableFormats.length > 0 && (
        <form.Field
          name="format"
          listeners={{ onChange: ({ value }) => suggestPlaces(value) }}
        >
          {(field) => (
            <FormComboboxField
              field={field}
              label={t("game.form.sportFormat")}
              required
              readOnly={isPending}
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
            readOnly={isPending}
          />
        )}
      </form.Field>

      <form.Field name="places">
        {(field) => <PlacesField field={field} readOnly={isPending} />}
      </form.Field>

      <form.Subscribe selector={({ values }) => values}>
        {({ place, court }) => (
          <PlaceFields
            place={place}
            court={court}
            visibility={visibility}
            onPlaceChange={(changed) => form.setFieldValue("place", changed)}
            onCourtChange={(changed) => form.setFieldValue("court", changed)}
            readOnly={isPending}
          />
        )}
      </form.Subscribe>

      <form.Field name="group">
        {(field) => {
          const props = {
            value: field.state.value,
            onChange: field.handleChange,
            readOnly: isPending,
          };
          return groups ? (
            <GroupField groups={groups} {...props} />
          ) : (
            <GroupFieldReadHere {...props} />
          );
        }}
      </form.Field>

      <form.Field name="visibility">
        {(field) =>
          choices.length > 1 ? (
            <VisibilityRadioGroup
              home={home}
              choices={choices}
              value={visibility}
              onChange={field.handleChange}
              disabled={isPending}
            />
          ) : (
            <GameAudience game={{ ...home, visibility }} />
          )
        }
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

      {rules.length > 0 && (
        <GameRulesSection open={areRulesOpen} onOpenChange={setAreRulesOpen}>
          {rules.map((rule) => (
            <form.Field key={rule.name} name={`rules.${rule.name}`}>
              {(field) => <GameRuleField field={field} rule={rule} isSaving={isPending} />}
            </form.Field>
          ))}
        </GameRulesSection>
      )}

      {isInputRefused && <InputRefused />}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="submit" disabled={isPending} focusableWhenDisabled>
          {isPending ? t("common.pending.saving") : t("game.actions.create")}
        </Button>
      </div>
    </form>
  );
}
