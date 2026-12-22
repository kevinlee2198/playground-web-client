"use client";

import { saveTennisStats } from "@/app/[locale]/game/tennis-stats-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { FormTextField } from "@/components/ui/form-field";
import { TypographySmall } from "@/components/ui/typography";
import type { TennisStatsRowFragment } from "@/lib/stats/tennis.generated";
import type { UserStatsRow } from "@/lib/types/stats/base";
import type { SaveTennisStatsInput } from "@/lib/types/stats/tennis";
import { nullToUndefined, undefinedToNull } from "@/lib/utils";
import { useForm } from "@tanstack/react-form";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";

const SERVING_FIELDS = [
  "aces",
  "doubleFaults",
  "firstServesIn",
  "firstServeAttempts",
  "firstServePointsWon",
  "firstServePointsPlayed",
  "secondServePointsWon",
  "secondServePointsPlayed",
] as const;

const RETURNING_FIELDS = [
  "breakPointsConverted",
  "breakPointsFaced",
  "returnPointsWon",
  "returnPointsPlayed",
] as const;

const GENERAL_FIELDS = [
  "winners",
  "unforcedErrors",
  "totalPointsWon",
] as const;

const STAT_FIELDS = [
  ...SERVING_FIELDS,
  ...RETURNING_FIELDS,
  ...GENERAL_FIELDS,
] as const;

type StatField = (typeof STAT_FIELDS)[number];

interface TennisStatsFormProps {
  gameId: string;
  initialData: UserStatsRow<TennisStatsRowFragment>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function buildDefaultValues(
  data: TennisStatsRowFragment,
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
): SaveTennisStatsInput {
  const input: SaveTennisStatsInput = { userId, gameId };
  for (const field of STAT_FIELDS) {
    input[field] = undefinedToNull(value[field]);
  }
  return input;
}

export function TennisStatsForm({
  gameId,
  initialData,
  open,
  onOpenChange,
}: TennisStatsFormProps) {
  const t = useTranslations();
  const tennisT = useTranslations("game.stats.tennis");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: buildDefaultValues(initialData),
    onSubmit: async ({ value }) => {
      setError(null);

      startTransition(async () => {
        const input = buildInput(value, initialData.user.id, gameId);
        const result = await saveTennisStats(input);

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

  function renderFieldGroup(fields: readonly StatField[]) {
    return (
      <FieldGroup className="sm:grid sm:grid-cols-2">
        {fields.map((field) => (
          <form.Field key={field} name={field}>
            {(fieldApi) => (
              <FormTextField
                field={fieldApi}
                label={tennisT(field)}
                type="number"
                disabled={isPending}
                placeholder="0"
              />
            )}
          </form.Field>
        ))}
      </FieldGroup>
    );
  }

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
          <div className="space-y-2">
            <TypographySmall>{tennisT("sections.serving")}</TypographySmall>
            {renderFieldGroup(SERVING_FIELDS)}
          </div>

          <div className="space-y-2">
            <TypographySmall>{tennisT("sections.returning")}</TypographySmall>
            {renderFieldGroup(RETURNING_FIELDS)}
          </div>

          <div className="space-y-2">
            <TypographySmall>{tennisT("sections.general")}</TypographySmall>
            {renderFieldGroup(GENERAL_FIELDS)}
          </div>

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
