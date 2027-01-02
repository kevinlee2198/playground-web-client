"use client";

import { useMoveOn } from "@/components/playground/arrival";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormDayField } from "@/components/ui/form-field";
import { InputRefused } from "@/features/game-page/form/game-form-fields";
import { useChange } from "@/hooks/use-change";
import { daysFrom } from "@/lib/days-from";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { endWeeklyGame } from "./actions";
import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

interface EndWeeklyGameProps {
  groupId: string;
  weeklyGame: Pick<OpenedWeeklyGameFragment, "id" | "lastDay">;
  today: string;
  hasUnsavedChanges: boolean;
}

export function EndWeeklyGame({ hasUnsavedChanges, ...props }: EndWeeklyGameProps) {
  const t = useTranslations("groups.weekly.end");
  const change = useChange();
  const [isSaving] = change;
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="flex flex-col border-t pt-6 sm:flex-row">
      <AlertDialog open={isOpen} onOpenChange={isSaving ? undefined : setIsOpen}>
        <AlertDialogTrigger render={<Button variant="destructive" className="min-h-11" />}>
          {t("action")}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {hasUnsavedChanges ? `${t("laterGames")} ${t("unsaved")}` : t("laterGames")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <LastDayForm change={change} {...props} />
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface LastDayFormProps extends Omit<EndWeeklyGameProps, "hasUnsavedChanges"> {
  change: ReturnType<typeof useChange>;
}

function LastDayForm({
  change: [isSaving, send],
  groupId,
  weeklyGame: { id: seriesId, lastDay: openedLastDay },
  today,
}: LastDayFormProps) {
  const t = useTranslations();
  const moveOn = useMoveOn();
  const [isInputRefused, setIsInputRefused] = useState(false);
  const form = useForm({
    defaultValues: { lastDay: openedLastDay ?? today },
    listeners: { onChange: () => setIsInputRefused(false) },
    onSubmit: ({ value: { lastDay } }) => {
      setIsInputRefused(false);
      send((owner) => endWeeklyGame(owner, { seriesId, lastDay }), {
        worked: () => moveOn(`/group/${groupId}`),
        input: () => setIsInputRefused(true),
      });
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
      className="flex flex-col gap-6"
    >
      <form.Field name="lastDay">
        {(field) => (
          <FormDayField
            field={field}
            label={t("groups.weekly.form.lastDay")}
            readOnly={isSaving}
            range={daysFrom(today)}
          />
        )}
      </form.Field>
      {isInputRefused ? <InputRefused>{t("groups.weekly.end.checkDay")}</InputRefused> : null}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isSaving}>{t("common.actions.cancel")}</AlertDialogCancel>
        <AlertDialogAction
          type="submit"
          variant="destructive"
          disabled={isSaving}
          focusableWhenDisabled
        >
          {t("groups.weekly.end.confirm")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
