"use client";

import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import {
  FormOptionalTimeField,
  FormTextareaField,
  FormTextField,
} from "@/components/ui/form-field";
import { GameAudience } from "@/features/game/game-audience";
import { gamePath } from "@/features/game/game-link";
import { enteredNameOf } from "@/features/game/score/side-name";
import { logGame } from "@/features/game-page/actions";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import {
  draftOf,
  MAX_SETS,
  type ScoreDraft,
} from "@/features/game-page/scoreboard/score-draft";
import { ScoreFields } from "@/features/game-page/scoreboard/score-fields";
import type { GameVisibility, SportType } from "@/graphql/enums.generated";
import type { VenueDetailsFragment } from "@/graphql/place.generated";
import { useChange } from "@/hooks/use-change";
import { deviceTimeZone } from "@/hooks/use-viewer-time-zone";
import { useRouter } from "@/i18n/navigation";
import { getFormats, type SportFormat, SportTypeConfig } from "@/lib/constants";
import { pickedVenue } from "@/lib/place";
import { useForm, useSelector } from "@tanstack/react-form";
import { useFormatter, useTranslations } from "next-intl";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { newGameAudience } from "./audience-choices";
import {
  Consequence,
  FormatField,
  InputRefused,
  showFirstComplaint,
  SportField,
} from "./game-form-fields";
import { GroupField, GroupFieldReadHere } from "./group-field";
import { GroupGamesOfDay } from "./group-games-of-day";
import { PlaceFields } from "./place-fields";
import { PlayedDayField, useToday } from "./played-day-field";
import {
  type ChosenPerson,
  complaintsAbout,
  isSingles,
  type PlayedGame,
  type PlayedSide,
  placesOnSide,
  playedGameInput,
} from "./played-game";
import { SidePeopleField } from "./side-people-field";
import { VisibilityRadioGroup } from "./visibility-radio-group";

function emptyScoreOf(sport: SportType): ScoreDraft | null {
  return draftOf(SportTypeConfig[sport].score, null, null, null);
}

function keepEnterFromSaving(event: KeyboardEvent) {
  if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
}

interface PlayedGameFormProps {
  viewerId: string;
  sportType?: SportType;
  format?: SportFormat;
  day?: string;
  venue?: VenueDetailsFragment | null;
  groups: GroupToAddToFragment[] | null;
  openedFrom?: GroupToAddToFragment;
}

export function PlayedGameForm({
  viewerId,
  sportType: openedSportType,
  format: openedFormat,
  day,
  venue = null,
  groups,
  openedFrom,
}: PlayedGameFormProps) {
  const t = useTranslations();
  const formatter = useFormatter();
  const id = useId();
  const router = useRouter();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const [isInputRefused, setIsInputRefused] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const [takenOff, setTakenOff] = useState<string | null>(null);
  const [openedOn] = useState(useToday());
  const viewer: ChosenPerson = {
    id: viewerId,
    name: t("common.labels.you"),
    athlete: { userId: viewerId },
  };

  const formRef = useRef<HTMLFormElement>(null);
  const form = useForm({
    defaultValues: {
      sportType: openedSportType as SportType,
      format: openedFormat,
      day: day ?? openedOn,
      time: "" as string | null,
      sides: [
        { name: "", people: [viewer], typed: "" },
        { name: "", people: [], typed: "" },
      ] as PlayedSide[],
      score: openedSportType ? emptyScoreOf(openedSportType) : null,
      place: venue && pickedVenue(venue),
      court: "",
      description: "",
      group: openedFrom ?? null,
      visibility: undefined as GameVisibility | undefined,
    } satisfies PlayedGame,
    validators: { onSubmit: ({ value }) => complaintsAbout(value, t) },
    onSubmit: ({ value }) => {
      const { visibility } = newGameAudience({ ...value, groups, isRecorded: true });
      const input = playedGameInput({ ...value, visibility }, requestId, deviceTimeZone(), t);
      setIsInputRefused(false);
      send((owner) => logGame(owner, input), {
        worked: ({ game }) => router.push(gamePath(game)),
        input: () => setIsInputRefused(true),
        readAgain: () => setRefusals((count) => count + 1),
      });
    },
    onSubmitInvalid: () => showFirstComplaint(formRef.current),
  });

  const entered = useSelector(form.store, ({ values }) => values);
  const { sportType, format, sides, score, place, court, group } = entered;
  const { home, choices, visibility } = newGameAudience({ ...entered, groups, isRecorded: true });
  const chosenIds = new Set(sides.flatMap(({ people }) => people.map((person) => person.id)));
  const formats = sportType ? getFormats(sportType) : [];
  const headings = sides.map((_side, index) =>
    t(isSingles(format) ? "game.played.side" : "game.played.team", { number: index + 1 }),
  );
  const [nameA, nameB] = sides.map(
    ({ name, people }, index) =>
      enteredNameOf({
        name: isSingles(format) ? null : name.trim(),
        athletes: people.map((person) => ({ person: { name: person.name } })),
      }) ?? headings[index],
  );

  function forgetComplaintsAboutSides() {
    for (const index of sides.keys()) {
      for (const part of ["name", "people", "typed"] as const) {
        form.setFieldMeta(`sides[${index}].${part}`, (meta) => ({ ...meta, errorMap: {} }));
      }
    }
  }

  function startScoreOf(sport: SportType | null) {
    if (!sport) return;
    if (score?.kind === SportTypeConfig[sport].score.kind) return;
    form.setFieldValue("score", emptyScoreOf(sport));
  }

  function changeGroup(chosen: GroupToAddToFragment | null) {
    if (chosen?.id === group?.id) return;
    form.setFieldValue("group", chosen);
    const names: string[] = [];
    for (const [index, { people }] of sides.entries()) {
      const gone = people.filter(({ athlete }) => athlete.memberId);
      if (gone.length === 0) continue;
      names.push(...gone.map(({ name }) => name));
      form.setFieldValue(
        `sides[${index}].people`,
        people.filter((person) => !gone.includes(person)),
      );
    }
    setTakenOff(
      group && names.length > 0
        ? t("game.played.onlyInOtherGroup", { group: group.name, names: formatter.list(names) })
        : null,
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      onKeyDown={keepEnterFromSaving}
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
      className="space-y-6"
    >
      <form.Field
        name="sportType"
        listeners={{
          onChange: ({ value }) => {
            form.setFieldValue("format", undefined);
            forgetComplaintsAboutSides();
            startScoreOf(value);
          },
        }}
      >
        {(field) => <SportField field={field} readOnly={isSaving} />}
      </form.Field>

      {formats.length > 0 ? (
        <form.Field name="format" listeners={{ onChange: forgetComplaintsAboutSides }}>
          {(field) => <FormatField field={field} formats={formats} readOnly={isSaving} />}
        </form.Field>
      ) : null}

      <form.Field name="group">
        {(field) => {
          const props = {
            value: field.state.value,
            onChange: changeGroup,
            readOnly: isSaving,
          };
          return (
            <div>
              {groups ? (
                <GroupField groups={groups} {...props} />
              ) : (
                <GroupFieldReadHere {...props} />
              )}
              <Consequence>{takenOff}</Consequence>
            </div>
          );
        }}
      </form.Field>

      <form.Field name="day">
        {(field) => (
          <div>
            <PlayedDayField field={field} readOnly={isSaving} />
            {group ? (
              <GroupGamesOfDay
                key={`${group.id} ${field.state.value} ${refusals}`}
                group={group}
                day={field.state.value}
              />
            ) : null}
          </div>
        )}
      </form.Field>

      <form.Field name="time">
        {(field) => (
          <FormOptionalTimeField
            field={field}
            label={t("game.form.startTime")}
            removeLabel={t("game.played.removeTime")}
            readOnly={isSaving}
          />
        )}
      </form.Field>

      <FieldSet disabled={isSaving}>
        <FieldLegend>{t("game.played.who")}</FieldLegend>
        {headings.map((heading, index) => {
          const headingId = `${id}-side-${index}`;
          return (
            <FieldSet key={index} className="min-w-0 gap-4 rounded-md border p-4">
              <FieldLegend id={headingId} variant="label" className="mb-0 px-1">
                {heading}
              </FieldLegend>
              {isSingles(format) ? null : (
                <form.Field name={`sides[${index}].name`}>
                  {(field) => (
                    <FormTextField field={field} label={t("game.participants.teamName")} />
                  )}
                </form.Field>
              )}
              <form.Field name={`sides[${index}].people`}>
                {(field) => (
                  <form.Field name={`sides[${index}].typed`}>
                    {(typed) => (
                      <SidePeopleField
                        headingId={headingId}
                        people={field.state.value}
                        onChange={field.handleChange}
                        text={typed.state.value}
                        onTextChange={typed.handleChange}
                        places={placesOnSide(format)}
                        chosenIds={chosenIds}
                        viewer={viewer}
                        group={group}
                        refusals={refusals}
                        complaint={
                          (typed.state.meta.errors[0] ?? field.state.meta.errors[0])?.message ??
                          null
                        }
                      />
                    )}
                  </form.Field>
                )}
              </form.Field>
            </FieldSet>
          );
        })}
      </FieldSet>

      {sportType && score ? (
        <form.Field name="score">
          {(field) => (
            <FieldSet className="min-w-0 gap-3">
              <FieldLegend>{t("game.played.finalScore")}</FieldLegend>
              <ScoreFields
                sport={sportType}
                draft={score}
                onChange={field.handleChange}
                nameA={nameA}
                nameB={nameB}
                start={null}
                limit={MAX_SETS}
                isSaving={isSaving}
                issues={field.state.meta.errors.flatMap((issue) => issue ?? [])}
              />
            </FieldSet>
          )}
        </form.Field>
      ) : null}

      <PlaceFields
        place={place}
        court={court}
        isRecorded
        visibility={visibility}
        onPlaceChange={(changed) => form.setFieldValue("place", changed)}
        onCourtChange={(changed) => form.setFieldValue("court", changed)}
        readOnly={isSaving}
      />

      <form.Field name="description">
        {(field) => (
          <FormTextareaField field={field} label={t("game.form.note")} readOnly={isSaving} />
        )}
      </form.Field>

      <form.Field name="visibility">
        {(field) =>
          choices.length > 1 ? (
            <VisibilityRadioGroup
              home={home}
              choices={choices}
              value={visibility}
              onChange={field.handleChange}
              disabled={isSaving}
            />
          ) : (
            <GameAudience game={{ ...home, visibility }} />
          )
        }
      </form.Field>

      {isInputRefused ? <InputRefused>{t("game.played.checkGame")}</InputRefused> : null}

      <div className="flex justify-end pt-2">
        <Button type="submit" className="min-h-11" disabled={isSaving} focusableWhenDisabled>
          {isSaving ? t("common.pending.saving") : t("common.actions.save")}
        </Button>
      </div>
    </form>
  );
}
