"use client";

import { updateGame } from "@/features/game-page/actions";
import { Button } from "@/components/ui/button";
import {
  FormDateTimeField,
  FormSwitchField,
  FormTextareaField,
} from "@/components/ui/form-field";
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
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { NOTE_MAX_LENGTH } from "@/lib/constants";
import { type PickedPlace, placeInputOf } from "@/lib/place";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";
import { z } from "zod";
import { audienceChoices, homeIn } from "./audience-choices";
import {
  InputRefused,
  PlacesField,
  showFirstComplaint,
  updateGameFormSchema,
} from "./game-form-fields";
import { GameRuleField, GameRulesSection } from "./game-rule-fields";
import { GroupFieldReadHere } from "./group-field";
import { PlaceFields } from "./place-fields";
import { StatEntryModeRadioGroup } from "./stat-entry-mode-radio-group";
import { VisibilityRadioGroup } from "./visibility-radio-group";

interface UpdateGameFormProps {
  change: ReturnType<typeof useChange>;
  gameId: string;
  isRecorded: boolean;
  home: GameHomeFragment;
  canSetVisibility: boolean;
  canChangeGroup: boolean;
  canLimitPlaces: boolean;
  isStartFixed: boolean;
  currentLocalStart: string;
  currentDescription: string | null;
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
  currentDescription: string | null,
  metadata: GameMetadataFragment,
  currentPlaces: number | null,
  currentPlace: PickedPlace | null,
  currentCourt: string | null,
  currentVisibility: GameVisibility,
  currentStatEntryMode: StatEntryMode,
) {
  return {
    localStart: currentLocalStart,
    description: currentDescription ?? "",
    rules: rulesOf(metadata),
    places: currentPlaces ?? undefined,
    place: currentPlace,
    court: currentCourt ?? "",
    visibility: currentVisibility,
    statEntryMode: currentStatEntryMode,
  };
}

type GameValues = ReturnType<typeof buildDefaultValues>;

const NOT_MOVED = { group: null as GroupToAddToFragment | null, isTakenOut: false };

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
  groupId: GameUpdate["groupId"],
): GameUpdate | null {
  const { rules: openedRules, ...openedGame } = opened;
  const { rules, ...game } = value;
  const changedGame = changedValues(openedGame, game);
  const changedRules = changedValues(openedRules, rules);
  const areRulesChanged = Object.keys(changedRules).length > 0;
  const isMoved = groupId !== undefined;
  if (!areRulesChanged && !isMoved && Object.keys(changedGame).length === 0) return null;

  const { localStart, description, places, place, visibility, statEntryMode } = changedGame;
  return {
    id: gameId,
    localStart,
    description: description === undefined ? undefined : description.trim() || null,
    places,
    place: place && placeInputOf(place),
    court: changedCourt(changedGame, value.court),
    groupId,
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
  canChangeGroup,
  canLimitPlaces,
  isStartFixed,
  currentLocalStart,
  currentDescription,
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
  const [refusals, setRefusals] = useState(0);
  const [areRulesOpen, setAreRulesOpen] = useState(false);
  const [opened] = useState(() =>
    buildDefaultValues(
      currentLocalStart,
      currentDescription,
      metadata,
      currentPlaces,
      currentPlace,
      currentCourt,
      currentVisibility,
      currentStatEntryMode,
    ),
  );

  const rules = getRules(sportType);

  function isMovedToAnotherDay(localStart: string) {
    return (
      localStart !== opened.localStart &&
      localStart.slice(0, 10) !== currentLocalStart.slice(0, 10)
    );
  }

  const canMoveIn = canChangeGroup && home.belongsTo === GameBelongsTo.NOTHING;
  const canTakeOut = canChangeGroup && home.belongsTo === GameBelongsTo.GROUP;

  function afterSave({ group, isTakenOut, visibility }: GameValues & typeof NOT_MOVED) {
    if (canMoveIn && group) {
      const isByInvitation = visibility === GameVisibility.PROTECTED;
      return {
        groupId: group.id,
        home: homeIn(group),
        visibility: isByInvitation ? GameVisibility.PRIVATE : visibility,
        canChoose: canSetVisibility && group.canUpdate,
      };
    }
    if (canTakeOut && isTakenOut) {
      return { groupId: null, home: homeIn(null), visibility, canChoose: false };
    }
    return { home, visibility, canChoose: canSetVisibility };
  }

  function whoWillSeeGroupGame(visibility: GameVisibility) {
    if (home.belongsTo !== GameBelongsTo.GROUP || visibility === opened.visibility) return null;
    if (visibility === GameVisibility.PUBLIC) {
      return t("game.form.everyoneWillSee", { count: inCount });
    }
    if (opened.visibility === GameVisibility.PRIVATE) return t("game.form.peopleOutsideCanOpen");
    return null;
  }

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: { ...opened, ...NOT_MOVED },
    validators: { onSubmit: updateGameFormSchema(t, sportType, opened.rules) },
    onSubmit: ({ value }) => {
      setIsInputRefused(false);

      const { group: _group, isTakenOut: _isTakenOut, ...game } = value;
      const { groupId, visibility: chosen } = afterSave(value);
      const visibility = canSetVisibility ? chosen : opened.visibility;
      const input = changedInput(gameId, sportType, opened, { ...game, visibility }, groupId);
      if (!input) {
        onSuccess?.();
        return;
      }

      send((owner) => updateGame(owner, input), {
        worked: onSuccess,
        input: () => setIsInputRefused(true),
        readAgain: () => setRefusals((count) => count + 1),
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
                {isMovedToAnotherDay(field.state.value) && t("game.form.anotherDay")}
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
        {(values) => (
          <PlaceFields
            place={values.place}
            court={values.court}
            isRecorded={isRecorded}
            visibility={afterSave(values).visibility}
            onPlaceChange={(changed) => form.setFieldValue("place", changed)}
            onCourtChange={(changed) => form.setFieldValue("court", changed)}
            readOnly={isPending}
          />
        )}
      </form.Subscribe>

      {isRecorded && (
        <form.Field
          name="description"
          validators={{
            onSubmit: z
              .string()
              .trim()
              .max(NOTE_MAX_LENGTH, t("common.errors.tooLong", { max: NOTE_MAX_LENGTH })),
          }}
        >
          {(field) => (
            <FormTextareaField field={field} label={t("game.form.note")} readOnly={isPending} />
          )}
        </form.Field>
      )}

      {canMoveIn && (
        <form.Field name="group">
          {(field) => (
            <div>
              <GroupFieldReadHere
                readAgainWhen={refusals}
                value={field.state.value}
                onChange={field.handleChange}
                readOnly={isPending}
              />
              <Consequence>
                {field.state.value && t("game.form.groupWillSee", { name: field.state.value.name })}
              </Consequence>
            </div>
          )}
        </form.Field>
      )}

      {canTakeOut && (
        <form.Field name="isTakenOut">
          {(field) => (
            <FormSwitchField
              field={field}
              label={t("game.form.takeOutOfGroup")}
              readOnly={isPending}
            />
          )}
        </form.Field>
      )}

      <form.Subscribe selector={({ values }) => values}>
        {(values) => {
          const { home: homeAfter, visibility, canChoose } = afterSave(values);
          return (
            <div>
              {canChoose ? (
                <VisibilityRadioGroup
                  home={homeAfter}
                  choices={audienceChoices(homeAfter.belongsTo, isRecorded)}
                  value={visibility}
                  onChange={(chosen) => form.setFieldValue("visibility", chosen)}
                  disabled={isPending}
                />
              ) : (
                <GameAudience
                  game={{
                    ...homeAfter,
                    visibility: canSetVisibility ? visibility : currentVisibility,
                  }}
                />
              )}
              <Consequence>{canSetVisibility && whoWillSeeGroupGame(visibility)}</Consequence>
            </div>
          );
        }}
      </form.Subscribe>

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

      {isInputRefused && <InputRefused>{t("game.errors.checkGame")}</InputRefused>}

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
