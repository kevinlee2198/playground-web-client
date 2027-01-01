"use client";

import { useMoveOn } from "@/components/playground/arrival";
import { ChoiceCardRadioGroup } from "@/components/playground/choice-card-radio-group";
import { nameRefused, nameSchema } from "@/components/playground/name-form";
import { Button } from "@/components/ui/button";
import { FormTextField } from "@/components/ui/form-field";
import {
  FormatField,
  showFirstComplaint,
  SportField,
} from "@/features/game-page/form/game-form-fields";
import { sportInput } from "@/features/game-page/form/sport-input";
import { LeagueVisibility, SportType } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { deviceTimeZone } from "@/hooks/use-viewer-time-zone";
import { getFormats, SportFormat } from "@/lib/constants";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { z } from "zod";
import { createLeague } from "./actions";

export function NewLeagueForm() {
  const t = useTranslations();
  const moveOn = useMoveOn();
  const [isSaving, send] = useChange();
  const [requestId] = useState(() => crypto.randomUUID());
  const formRef = useRef<HTMLFormElement>(null);

  const form = useForm({
    defaultValues: {
      name: "",
      sportType: undefined as unknown as SportType,
      format: undefined as SportFormat | undefined,
      visibility: LeagueVisibility.PUBLIC as LeagueVisibility,
    },
    onSubmitInvalid: () => showFirstComplaint(formRef.current),
    onSubmit: ({ value: { name, sportType, format, visibility } }) =>
      send(
        (owner) =>
          createLeague(owner, {
            requestId,
            name: name.trim(),
            firstSeasonName: t("leagues.new.firstSeason"),
            visibility,
            timezone: deviceTimeZone(),
            gameDefaults: sportInput(sportType, format, {}),
          }),
        {
          worked: ({ league }) => moveOn(`/league/${league.id}?tab=teams`),
          input: () => {
            form.setFieldMeta("name", nameRefused(t));
            formRef.current?.querySelector("input")?.focus();
          },
        },
      ),
  });

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="space-y-4"
    >
      <form.Field name="name" validators={{ onSubmit: nameSchema(t) }}>
        {(field) => (
          <FormTextField
            field={field}
            label={t("game.answers.bring.name")}
            required
            readOnly={isSaving}
            autoComplete="off"
          />
        )}
      </form.Field>

      <form.Field
        name="sportType"
        validators={{ onSubmit: z.enum(SportType, t("game.form.selectSport")) }}
        listeners={{ onChange: () => form.setFieldValue("format", undefined) }}
      >
        {(field) => <SportField field={field} readOnly={isSaving} />}
      </form.Field>

      <form.Subscribe selector={({ values }) => values.sportType}>
        {(sportType) => {
          const formats = sportType ? getFormats(sportType) : [];
          return formats.length > 0 ? (
            <form.Field
              name="format"
              validators={{ onSubmit: z.enum(SportFormat, t("game.form.selectFormat")) }}
            >
              {(field) => <FormatField field={field} formats={formats} readOnly={isSaving} />}
            </form.Field>
          ) : null;
        }}
      </form.Subscribe>

      <form.Field name="visibility">
        {({ state, handleChange }) => (
          <ChoiceCardRadioGroup
            legend={t("game.audience.label")}
            options={[
              {
                value: LeagueVisibility.PUBLIC,
                title: t("game.audience.PUBLIC"),
                description: t("leagues.visibility.PUBLIC"),
              },
              {
                value: LeagueVisibility.UNLISTED,
                title: t("game.audience.only.SEASON"),
                description: t("leagues.visibility.UNLISTED"),
              },
            ]}
            value={state.value}
            onChange={handleChange}
            disabled={isSaving}
          />
        )}
      </form.Field>

      <div className="flex justify-end pt-2">
        <Button
          type="submit"
          disabled={isSaving}
          focusableWhenDisabled
          className="min-h-11 w-full sm:w-auto"
        >
          {isSaving ? t("common.pending.saving") : t("leagues.new.submit")}
        </Button>
      </div>
    </form>
  );
}
