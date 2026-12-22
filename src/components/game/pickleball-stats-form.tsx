"use client";

import { savePickleballStats } from "@/app/[locale]/game/pickleball-stats-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { FormTextField } from "@/components/ui/form-field";
import type { PickleballStatsRowFragment } from "@/lib/stats/pickleball.generated";
import type { UserStatsRow } from "@/lib/types/stats/base";
import type { SavePickleballStatsInput } from "@/lib/types/stats/pickleball";
import { nullToUndefined, undefinedToNull } from "@/lib/utils";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

const STAT_FIELDS = [
  "aces",
  "faults",
  "doubleFaults",
  "pointsWon",
  "winners",
  "unforcedErrors",
  "forcedErrors",
  "dinks",
  "drives",
  "drops",
  "lobs",
  "volleys",
  "overheads",
] as const;

type StatField = (typeof STAT_FIELDS)[number];

interface PickleballStatsFormProps {
  gameId: string;
  initialData: UserStatsRow<PickleballStatsRowFragment>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function buildDefaultValues(
  data: PickleballStatsRowFragment,
): Record<StatField, number | undefined> {
  const result = {} as Record<StatField, number | undefined>;
  for (const field of STAT_FIELDS) {
    result[field] = nullToUndefined(data[field]);
  }
  return result;
}

function buildInput(
  value: Record<StatField, number | undefined>,
  userId: string,
  gameId: string,
): SavePickleballStatsInput {
  const input: SavePickleballStatsInput = { userId, gameId };
  for (const field of STAT_FIELDS) {
    input[field] = undefinedToNull(value[field]);
  }
  return input;
}

export function PickleballStatsForm({
  gameId,
  initialData,
  open,
  onOpenChange,
}: PickleballStatsFormProps) {
  const t = useTranslations();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: buildDefaultValues(initialData),
    onSubmit: async ({ value }) => {
      setError(null);

      startTransition(async () => {
        const input = buildInput(value, initialData.user.id, gameId);
        const result = await savePickleballStats(input);

        if (result.success) {
          toast.add({ title: t("game.success.statsSaved"), type: "success" });
          onOpenChange(false);
        } else {
          setError(result.message || t("game.errors.statsError"));
          toast.add({ title: result.message || t("game.errors.statsError"), type: "error" });
        }
      });
    },
  });

  const userName = initialData.user.displayName;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t("game.stats.editStats")} - {userName}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
          className="space-y-4"
        >
          <FieldGroup className="sm:grid sm:grid-cols-2">
            {STAT_FIELDS.map((field) => (
              <form.Field key={field} name={field}>
                {(fieldApi) => (
                  <FormTextField
                    field={fieldApi}
                    label={t(`game.stats.pickleball.${field}`)}
                    type="number"
                    disabled={isPending}
                    placeholder="0"
                  />
                )}
              </form.Field>
            ))}
          </FieldGroup>

          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-3">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? t("game.actions.saving") : t("actions.save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
