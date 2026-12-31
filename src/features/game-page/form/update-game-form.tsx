"use client";

import { updateGame } from "@/features/game-page/actions";
import { Button } from "@/components/ui/button";
import { FormDateTimeField } from "@/components/ui/form-field";
import { TypographyMuted } from "@/components/ui/typography";
import type { useChange } from "@/hooks/use-change";
import { GameAudience } from "@/features/game/game-audience";
import type { GameHomeFragment } from "@/features/game/game-audience.generated";
import { type GameRules, getRules, rulesOf } from "@/features/game/game-rules";
import {
  GameBelongsTo,
  GameVisibility,
  SportType,
  StatEntryMode,
} from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import type { GameUpdate } from "@/features/game-page/form/update-schemas";
import { type PickedPlace, placeInputOf } from "@/lib/place";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";
import {
  PlacesField,
  scrollToComplaint,
  showFirstComplaint,
  updateGameFormSchema,
} from "./game-form-fields";
import { GameRuleField, GameRulesSection } from "./game-rule-fields";
import { PlaceFields } from "./place-fields";
import { StatEntryModeRadioGroup } from "./stat-entry-mode-radio-group";
import { VisibilityRadioGroup } from "./visibility-radio-group";

interface UpdateGameFormProps {
  change: ReturnType<typeof useChange>;
  gameId: string;
  isRecorded: boolean;
  home: GameHomeFragment;
  canSetVisibility: boolean;
  canLimitPlaces: boolean;
  isStartFixed: boolean;
  currentLocalStart: string;
  metadata: GameMetadataFragment;
  sportType: SportType;
  currentPlaces: number | null;
  inCount: number;
  currentPlace: PickedPlace | null;
  currentCourt: string | null;
  currentVisibility: GameVisibility;
  currentStatEntryMode: StatEntryMode;
  onSuccess?: () => void;
  onCancel?: () => void;
}

function buildDefaultValues(
  currentLocalStart: string,
  metadata: GameMetadataFragment,
  currentPlaces: number | null,
  currentPlace: PickedPlace | null,
  currentCourt: string | null,
  currentVisibility: GameVisibility,
  currentStatEntryMode: StatEntryMode,
) {
  return {
    localStart: currentLocalStart,
    rules: rulesOf(metadata),
    places: currentPlaces ?? undefined,
    place: currentPlace,
    court: currentCourt ?? "",
    visibility: currentVisibility,
    statEntryMode: currentStatEntryMode,
  };
}

type GameValues = ReturnType<typeof buildDefaultValues>;

function changedValues<Values extends object>(opened: Values, value: Values): Partial<Values> {
  const names = Object.keys(value) as (keyof Values)[];
  return Object.fromEntries(
    names
      .filter((name) => (opened[name] ?? null) !== (value[name] ?? null))
      .map((name) => [name, value[name] ?? null]),
  ) as Partial<Values>;
}

function changedCourt({ place, court }: Partial<GameValues>, shown: string) {
  if (place !== undefined) return shown || undefined;
  return court === "" ? null : court;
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

  const { localStart, places, place, visibility, statEntryMode } = changedGame;
  return {
    id: gameId,
    localStart,
    places,
    place: place && placeInputOf(place),
    court: changedCourt(changedGame, value.court),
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
    case SportType.SOCCER:
      return { soccer: rules };
    default:
      sportType satisfies never;
  }
}

function Consequence({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      {children ? <TypographyMuted className="mt-2 text-pretty">{children}</TypographyMuted> : null}
    </div>
  );
}

export function UpdateGameForm({
  change: [isPending, send],
  gameId,
  isRecorded,
  home,
  canSetVisibility,
  canLimitPlaces,
  isStartFixed,
  currentLocalStart,
  metadata,
  sportType,
  currentPlaces,
  inCount,
  currentPlace,
  currentCourt,
  currentVisibility,
  currentStatEntryMode,
  onSuccess,
  onCancel,
}: UpdateGameFormProps) {
  const t = useTranslations();
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [areRulesOpen, setAreRulesOpen] = useState(false);
  const [opened] = useState(() =>
    buildDefaultValues(
      currentLocalStart,
      metadata,
      currentPlaces,
      currentPlace,
      currentCourt,
      currentVisibility,
      currentStatEntryMode,
    ),
  );

  const rules = getRules(sportType);
  const canBeProtected = !isRecorded && home.belongsTo === GameBelongsTo.NOTHING;
  const visibilityChoices = Object.values(GameVisibility).filter(
    (choice) =>
      choice !== GameVisibility.PROTECTED || canBeProtected || opened.visibility === choice,
  );

  function isMovedToAnotherDay(localStart: string) {
    return (
      localStart !== opened.localStart &&
      localStart.slice(0, 10) !== currentLocalStart.slice(0, 10)
    );
  }

  function isGroupGameOpened(visibility: GameVisibility) {
    return (
      home.belongsTo === GameBelongsTo.GROUP &&
      visibility === GameVisibility.PUBLIC &&
      opened.visibility !== GameVisibility.PUBLIC
    );
  }

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: opened,
    validators: { onSubmit: updateGameFormSchema(t, sportType, opened.rules) },
    onSubmit: ({ value }) => {
      setIsInputRefused(false);

      const visibility = canSetVisibility ? value.visibility : opened.visibility;
      const input = changedInput(gameId, sportType, opened, { ...value, visibility });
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
      {!isStartFixed && (
        <form.Field name="localStart">
          {(field) => (
            <div>
              <FormDateTimeField
                field={field}
                label={t("game.form.startDate")}
                timeLabel={t("game.form.startTime")}
                required
                readOnly={isPending}
              />
              <Consequence>
                {isMovedToAnotherDay(field.state.value) ? t("game.form.anotherDay") : null}
              </Consequence>
            </div>
          )}
        </form.Field>
      )}

      {canLimitPlaces && (
        <form.Field name="places">
          {(field) => <PlacesField field={field} readOnly={isPending} />}
        </form.Field>
      )}

      <form.Subscribe selector={({ values }) => values}>
        {({ place, court, visibility }) => (
          <PlaceFields
            place={place}
            court={court}
            isRecorded={isRecorded}
            visibility={visibility}
            onPlaceChange={(changed) => form.setFieldValue("place", changed)}
            onCourtChange={(changed) => form.setFieldValue("court", changed)}
            readOnly={isPending}
          />
        )}
      </form.Subscribe>

      {canSetVisibility ? (
        <form.Field name="visibility">
          {(field) => (
            <div>
              <VisibilityRadioGroup
                home={home}
                choices={visibilityChoices}
                value={field.state.value}
                onChange={field.handleChange}
                disabled={isPending}
              />
              <Consequence>
                {isGroupGameOpened(field.state.value)
                  ? t("game.form.everyoneWillSee", { count: inCount })
                  : null}
              </Consequence>
            </div>
          )}
        </form.Field>
      ) : (
        <GameAudience game={{ ...home, visibility: currentVisibility }} />
      )}

      {!isRecorded && home.belongsTo !== GameBelongsTo.SEASON && (
        <form.Field name="statEntryMode">
          {(field) => (
            <StatEntryModeRadioGroup
              value={field.state.value}
              onChange={field.handleChange}
              disabled={isPending}
            />
          )}
        </form.Field>
      )}

      {rules.length > 0 && (
        <GameRulesSection open={areRulesOpen} onOpenChange={setAreRulesOpen}>
          {rules.map((rule) => (
            <form.Field key={rule.name} name={`rules.${rule.name}`}>
              {(field) => <GameRuleField field={field} rule={rule} isSaving={isPending} />}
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
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          {t("common.actions.cancel")}
        </Button>
        <Button type="submit" disabled={isPending} focusableWhenDisabled>
          {isPending ? t("common.pending.saving") : t("common.actions.save")}
        </Button>
      </div>
    </form>
  );
}
