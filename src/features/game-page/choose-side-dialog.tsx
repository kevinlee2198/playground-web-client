"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { type ErrorWithoutInput, useChange } from "@/hooks/use-change";
import type { Outcome, Owner } from "@/lib/graphql/change";
import { useTranslations } from "next-intl";

interface ChooseSideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: () => HTMLElement | null;
  title: string;
  description?: string;
  choices: { label: string; winnerSideId: string | null }[];
  act: (
    owner: Owner,
    winnerSideId: string | null,
  ) => Promise<Outcome<unknown, ErrorWithoutInput>>;
  onDone: (winnerSideId: string | null) => void;
}

export function ChooseSideDialog({
  open,
  onOpenChange,
  finalFocus,
  title,
  description,
  choices,
  act,
  onDone,
}: ChooseSideDialogProps) {
  const t = useTranslations("common.actions");
  const [isSending, send] = useChange();

  return (
    <AlertDialog open={open} onOpenChange={isSending ? undefined : onOpenChange}>
      <AlertDialogContent finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          {choices.map(({ label, winnerSideId }) => (
            <Button
              key={winnerSideId}
              variant="outline"
              className="h-auto min-h-11 whitespace-normal"
              disabled={isSending}
              focusableWhenDisabled
              onClick={() =>
                send((owner) => act(owner, winnerSideId), { worked: () => onDone(winnerSideId) })
              }
            >
              {label}
            </Button>
          ))}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSending}>{t("cancel")}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
