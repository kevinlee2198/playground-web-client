"use client";

import { Button } from "@/components/ui/button";
import { FormDayField } from "@/components/ui/form-field";
import { TypographyH2, TypographyMuted, TypographyP } from "@/components/ui/typography";
import { InputRefused } from "@/features/game-page/form/game-form-fields";
import { useChange } from "@/hooks/use-change";
import { daysFrom } from "@/lib/days-from";
import { focusHeading } from "@/lib/focus-heading";
import { formatCalendarDay } from "@/lib/game-date";
import { useForm } from "@tanstack/react-form";
import { X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { addSkipDate, removeSkipDate } from "./actions";
import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

const TITLE_ID = "no-game-on";

interface SkipDatesProps {
  weeklyGame: Pick<OpenedWeeklyGameFragment, "id" | "lastDay" | "skipDates">;
  today: string;
}

export function SkipDates({
  weeklyGame: { id: seriesId, lastDay, skipDates },
  today,
}: SkipDatesProps) {
  const t = useTranslations();
  const format = useFormatter();
  const [isSaving, send] = useChange();
  const [isInputRefused, setIsInputRefused] = useState(false);
  const form = useForm({
    defaultValues: { date: "" },
    listeners: { onChange: () => setIsInputRefused(false) },
    onSubmit: ({ value: { date }, formApi }) => {
      setIsInputRefused(false);
      send((owner) => addSkipDate(owner, { seriesId, date }), {
        worked: () => formApi.reset(),
        input: () => setIsInputRefused(true),
      });
    },
  });
  const toCome = skipDates.filter((date) => date >= today).toSorted();

  return (
    <section aria-labelledby={TITLE_ID} className="space-y-4">
      <TypographyH2 id={TITLE_ID} className="border-b-0 pb-0 text-xl">
        {t("groups.weekly.skip.title")}
      </TypographyH2>

      {toCome.length > 0 ? (
        <ul aria-labelledby={TITLE_ID} className="space-y-1">
          {toCome.map((date) => {
            const day = formatCalendarDay(format, date);
            return (
              <li key={date} className="flex min-h-11 items-center justify-between gap-3">
                <TypographyP>{day}</TypographyP>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("common.actions.removePerson", { name: day })}
                  className="-mr-2 min-h-11 min-w-11"
                  onClick={() =>
                    send((owner) => removeSkipDate(owner, { seriesId, date }), {
                      worked: () => focusHeading(TITLE_ID),
                    })
                  }
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        className="space-y-4"
      >
        <form.Field
          name="date"
          validators={{ onSubmit: z.string().min(1, t("common.errors.required")) }}
        >
          {(field) => (
            <FormDayField
              field={field}
              label={t("groups.weekly.skip.date")}
              readOnly={isSaving}
              range={daysFrom(today, lastDay)}
            />
          )}
        </form.Field>
        <TypographyMuted>{t("groups.weekly.skip.cancelInstead")}</TypographyMuted>
        {isInputRefused ? (
          <InputRefused>{t("groups.weekly.skip.chooseAnother")}</InputRefused>
        ) : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="outline"
            disabled={isSaving}
            focusableWhenDisabled
            className="min-h-11 w-full sm:w-auto"
          >
            {t("common.actions.add")}
          </Button>
        </div>
      </form>
    </section>
  );
}
