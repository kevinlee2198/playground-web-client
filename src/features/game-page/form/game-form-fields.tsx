import { FormComboboxField, FormTextField } from "@/components/ui/form-field";
import { TypographyMuted } from "@/components/ui/typography";
import { SportType } from "@/graphql/enums.generated";
import { getFormats, SportFormat } from "@/lib/constants";
import { type GameRules, getRules } from "@/features/game/game-rules";
import type { Translator } from "@/i18n/translator";
import type { AnyFieldApi } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { z } from "zod";

function checkRules(
  t: Translator,
  sportType: SportType,
  value: Partial<GameRules>,
  opened: Partial<GameRules>,
  context: z.RefinementCtx,
) {
  for (const rule of getRules(sportType)) {
    if (rule.kind !== "number") continue;
    const typed = value[rule.name] ?? null;
    if (typed === null || typed === opened[rule.name]) continue;
    if (z.int().min(1).max(rule.max).safeParse(typed).success) continue;
    context.addIssue({
      code: "custom",
      message: t("common.errors.numberRange", { min: 1, max: rule.max }),
      path: ["rules", rule.name],
    });
  }
}

function placesSchema(t: Translator) {
  return z.int(t("game.errors.checkPlaces")).min(1, t("game.errors.checkPlaces")).nullish();
}

export function createGameFormSchema(t: Translator) {
  const schema = z
    .object({
      sportType: z.enum(SportType, t("game.form.selectSport")),
      format: z.enum(SportFormat).nullish(),
      places: placesSchema(t),
      rules: z.custom<Partial<GameRules>>(),
    })
    .refine(
      ({ sportType, format }) => !!format || getFormats(sportType).length === 0,
      { error: t("game.form.selectFormat"), path: ["format"] },
    )
    .superRefine(({ sportType, rules }, context) =>
      checkRules(t, sportType, rules, {}, context),
    );
  return z.any().pipe(schema);
}

export function updateGameFormSchema(
  t: Translator,
  sportType: SportType,
  opened: Partial<GameRules>,
) {
  return z.any().pipe(
    z
      .object({ places: placesSchema(t), rules: z.custom<Partial<GameRules>>() })
      .superRefine(({ rules }, context) => checkRules(t, sportType, rules, opened, context)),
  );
}

interface GameFieldProps {
  field: AnyFieldApi;
  readOnly: boolean;
}

export function SportField({ field, readOnly }: GameFieldProps) {
  const t = useTranslations();

  return (
    <FormComboboxField
      field={field}
      label={t("game.form.sportType")}
      required
      readOnly={readOnly}
      placeholder={t("game.form.selectSport")}
      options={Object.values(SportType).map((sport) => ({
        value: sport,
        label: t(`sports.${sport}`),
      }))}
    />
  );
}

export function FormatField({
  field,
  formats,
  readOnly,
}: GameFieldProps & { formats: readonly SportFormat[] }) {
  const t = useTranslations();

  return (
    <FormComboboxField
      field={field}
      label={t("game.form.sportFormat")}
      required
      readOnly={readOnly}
      placeholder={t("game.form.selectFormat")}
      options={formats.map((format) => ({ value: format, label: t(`sportFormats.${format}`) }))}
    />
  );
}

export function PlacesField({ field, readOnly }: GameFieldProps) {
  const t = useTranslations("game.form");

  return (
    <FormTextField
      field={field}
      type="number"
      label={t("places")}
      placeholder={t("noLimit")}
      readOnly={readOnly}
    />
  );
}

export function Consequence({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div id={id} role="status">
      {children ? (
        <TypographyMuted className="mt-2 text-pretty wrap-anywhere">{children}</TypographyMuted>
      ) : null}
    </div>
  );
}

function scrollToComplaint(complaint: Element | null) {
  complaint?.scrollIntoView({ block: "center" });
}

export function InputRefused({ children }: { children: string }) {
  return (
    <div
      ref={scrollToComplaint}
      role="alert"
      className="rounded-md border border-destructive bg-destructive/10 p-3"
    >
      <TypographyMuted className="text-destructive">{children}</TypographyMuted>
    </div>
  );
}

export function showFirstComplaint(
  form: HTMLFormElement | null,
  openRules?: () => void,
) {
  if (openRules && form?.querySelector("[hidden] [aria-invalid=true]")) flushSync(openRules);
  const control = form?.querySelector<HTMLElement>("[aria-invalid=true], button[data-invalid]");
  if (!control) return;
  control.focus({ preventScroll: true });
  scrollToComplaint(control.closest("[data-slot=field], [data-slot=field-set]"));
}
