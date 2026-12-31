"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { TypographyH1, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { AccountState } from "@/graphql/enums.generated";
import { useChange } from "@/hooks/use-change";
import { useNowByMinute } from "@/hooks/use-now-by-minute";
import { formatCalendarDay, monthNames } from "@/lib/game-date";
import { useForm } from "@tanstack/react-form";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { z } from "zod";
import { readBirthDate, type EnteredDate } from "./birth-date";
import { openAccount } from "./open-account";

const NOTHING_ENTERED: EnteredDate = { month: null, day: "", year: "" };

interface BirthDateQuestionProps {
  onTooYoung: () => void;
  onSignOut: () => void;
}

export function BirthDateQuestion({ onTooYoung, onSignOut }: BirthDateQuestionProps) {
  const t = useTranslations();
  const format = useFormatter();
  const now = useNowByMinute();
  const [isSaving, send] = useChange();
  const id = useId();
  const monthRef = useRef<HTMLButtonElement>(null);
  const months = monthNames(format).map((label, index) => ({ value: String(index + 1), label }));

  const form = useForm({
    defaultValues: { date: NOTHING_ENTERED },
    onSubmitInvalid: () => monthRef.current?.focus(),
    onSubmit: ({ value }) => {
      const read = readBirthDate(value.date, new Date());
      if (!read) return;
      send((owner) => openAccount(owner, read.birthDate), {
        worked: ({ account }) => {
          if (account.state === AccountState.SIGN_IN_ENDED) onTooYoung();
        },
        input: () =>
          form.setFieldMeta("date", (meta) => ({
            ...meta,
            errorMap: { ...meta.errorMap, onSubmit: [{ message: t("account.checkBirthDate") }] },
          })),
      });
    },
  });

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mx-auto flex min-h-[50vh] max-w-md flex-col justify-center gap-6 px-4 py-8"
    >
      <div className="space-y-2 text-center">
        <TypographyH1 id={`${id}-title`} className="text-3xl">
          {t("account.birthDateQuestion")}
        </TypographyH1>
        <TypographyMuted>{t("account.birthDateReason")}</TypographyMuted>
      </div>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        className="flex flex-col gap-4"
      >
        <form.Field
          name="date"
          validators={{
            onSubmit: z.custom<EnteredDate>(
              (date) => readBirthDate(date as EnteredDate, new Date()) !== null,
              { error: t("account.checkBirthDate") },
            ),
          }}
        >
          {(field) => {
            const entered = field.state.value;
            const read = readBirthDate(entered, now);
            const errors = field.state.meta.errors.filter((error) => error !== undefined);
            const isInvalid = errors.length > 0 || undefined;
            const errorProps = {
              "aria-invalid": isInvalid,
              "aria-describedby": isInvalid && `${id}-error`,
            };
            const change = (part: Partial<EnteredDate>) =>
              field.handleChange({ ...entered, ...part });

            return (
              <>
                <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.25fr)] gap-3">
                  <Field>
                    <FieldLabel htmlFor={`${id}-month`}>{t("account.month")}</FieldLabel>
                    <Select
                      value={entered.month}
                      onValueChange={(month) => change({ month })}
                      items={months}
                      readOnly={isSaving}
                      autoComplete="bday-month"
                    >
                      <SelectTrigger
                        ref={monthRef}
                        id={`${id}-month`}
                        className="min-h-11 w-full"
                        {...errorProps}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {months.map(({ value, label }) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-day`}>{t("account.day")}</FieldLabel>
                    <Input
                      id={`${id}-day`}
                      name="bday-day"
                      autoComplete="bday-day"
                      inputMode="numeric"
                      className="min-h-11"
                      value={entered.day}
                      onChange={({ target }) => change({ day: target.value })}
                      readOnly={isSaving}
                      {...errorProps}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-year`}>{t("account.year")}</FieldLabel>
                    <Input
                      id={`${id}-year`}
                      name="bday-year"
                      autoComplete="bday-year"
                      inputMode="numeric"
                      className="min-h-11"
                      value={entered.year}
                      onChange={({ target }) => change({ year: target.value })}
                      readOnly={isSaving}
                      {...errorProps}
                    />
                  </Field>
                </div>
                <FieldError id={`${id}-error`} errors={errors} />
                <div aria-live="polite" className="min-h-7">
                  {read ? (
                    <TypographyP>
                      {t("account.enteredBirthDate", {
                        date: formatCalendarDay(format, read.birthDate),
                        age: read.age,
                      })}
                    </TypographyP>
                  ) : null}
                </div>
              </>
            );
          }}
        </form.Field>

        <Button type="submit" className="min-h-11" disabled={isSaving} focusableWhenDisabled>
          {isSaving ? <Spinner data-icon="inline-start" /> : null}
          {t("common.actions.continue")}
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={onSignOut}>
          {t("auth.signOut")}
        </Button>
      </form>
    </section>
  );
}
