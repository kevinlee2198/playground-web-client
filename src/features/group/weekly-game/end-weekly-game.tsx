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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormDayField } from "@/components/ui/form-field";
import { InputRefused } from "@/features/game-page/form/game-form-fields";
import { useChange } from "@/hooks/use-change";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { type MouseEvent, useRef, useState } from "react";
import { endWeeklyGame } from "./actions";
import { daysFrom } from "./days-from";
import type { OpenedWeeklyGameFragment } from "./weekly-game-pages.generated";

interface EndWeeklyGameProps {
  groupId: string;
  weeklyGame: Pick<OpenedWeeklyGameFragment, "id" | "lastDay">;
  today: string;
}

export function EndWeeklyGame({ groupId, weeklyGame, today }: EndWeeklyGameProps) {
  const t = useTranslations("groups.weekly");
  const common = useTranslations("common.actions");
  const change = useChange();
  const [isSaving] = change;
  const [isOpen, setIsOpen] = useState(false);
  const [asked, setAsked] = useState<"end" | "otherDays">("end");
  const openedFrom = useRef<HTMLButtonElement>(null);

  function ask(question: typeof asked, { currentTarget }: MouseEvent<HTMLButtonElement>) {
    openedFrom.current = currentTarget;
    setAsked(question);
    setIsOpen(true);
  }

  const question = {
    end: {
      title: t("end.title"),
      description: t("end.laterGames"),
      confirm: t("end.confirm"),
      next: `/group/${groupId}`,
    },
    otherDays: {
      title: t("otherDays.title"),
      description: `${t("otherDays.description")} ${t("end.laterGames")}`,
      confirm: common("continue"),
      next: `/group/${groupId}/weekly-game?after=${weeklyGame.id}`,
    },
  }[asked];

  return (
    <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row">
      <Button
        variant="outline"
        className="min-h-11"
        onClick={(event) => ask("otherDays", event)}
      >
        {t("otherDays.action")}
      </Button>
      <Button variant="destructive" className="min-h-11" onClick={(event) => ask("end", event)}>
        {t("end.action")}
      </Button>

      <AlertDialog open={isOpen} onOpenChange={isSaving ? undefined : setIsOpen}>
        <AlertDialogContent finalFocus={openedFrom}>
          <AlertDialogHeader>
            <AlertDialogTitle>{question.title}</AlertDialogTitle>
            <AlertDialogDescription>{question.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <LastDayForm
            change={change}
            weeklyGame={weeklyGame}
            today={today}
            confirmLabel={question.confirm}
            confirmVariant={asked === "end" ? "destructive" : "default"}
            next={question.next}
          />
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface LastDayFormProps extends Omit<EndWeeklyGameProps, "groupId"> {
  change: ReturnType<typeof useChange>;
  confirmLabel: string;
  confirmVariant: "default" | "destructive";
  next: string;
}

function LastDayForm({
  change: [isSaving, send],
  weeklyGame: { id: seriesId, lastDay: openedLastDay },
  today,
  confirmLabel,
  confirmVariant,
  next,
}: LastDayFormProps) {
  const t = useTranslations();
  const moveOn = useMoveOn();
  const [isInputRefused, setIsInputRefused] = useState(false);
  const form = useForm({
    defaultValues: { lastDay: openedLastDay ?? today },
    onSubmit: ({ value: { lastDay } }) => {
      setIsInputRefused(false);
      send((owner) => endWeeklyGame(owner, { seriesId, lastDay }), {
        worked: () => moveOn(next),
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
          variant={confirmVariant}
          disabled={isSaving}
          focusableWhenDisabled
        >
          {confirmLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}
