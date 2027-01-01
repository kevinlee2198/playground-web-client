"use client";

import { LoadError } from "@/components/playground/load-error";
import { Field, FieldLabel } from "@/components/ui/field";
import { LoadingStatus } from "@/components/ui/loading-status";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GroupToAddToFragment } from "@/features/game-page/reads/groups-to-add-to.generated";
import { readGroupsToAddTo } from "@/features/game-page/reads/read-groups-to-add-to";
import { useFirstPage } from "@/hooks/use-first-page";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Consequence } from "./game-form-fields";

const LABEL_ID = "group-label";
const REFUSED_ID = "group-refused";

export function isStillOffered(
  group: GroupToAddToFragment | null,
  groups: GroupToAddToFragment[] | null,
): boolean {
  return !group || !groups || groups.some(({ id }) => id === group.id);
}

interface GroupFieldProps {
  value: GroupToAddToFragment | null;
  onChange: (group: GroupToAddToFragment | null) => void;
  readOnly: boolean;
}

interface ReadHereProps {
  askedGroupId?: string;
  readAgainWhen: number;
  onRead?: (groups: GroupToAddToFragment[]) => void;
}

export function GroupField({
  groups,
  ...props
}: GroupFieldProps & ReadHereProps & { groups: GroupToAddToFragment[] | null }) {
  return groups ? (
    <GroupSelect groups={groups} {...props} />
  ) : (
    <GroupFieldReadHere {...props} />
  );
}

function GroupSelect({
  groups,
  value,
  onChange,
  readOnly,
  children,
}: GroupFieldProps & { groups: GroupToAddToFragment[] | null; children?: ReactNode }) {
  const t = useTranslations();
  if (groups?.length === 0 && !value) return null;

  const isOffered = isStillOffered(value, groups);
  const offered = !value || isOffered ? (groups ?? []) : [value, ...(groups ?? [])];
  const options = [
    { value: null, label: t("common.labels.none") },
    ...offered.map(({ id, name }) => ({ value: id, label: name })),
  ];

  return (
    <div>
      <Field>
        <FieldLabel id={LABEL_ID} htmlFor="group">
          {t("game.form.group")}
        </FieldLabel>
        {groups ? (
          <Select<string>
            value={value?.id ?? null}
            onValueChange={(id, { reason }) => {
              // Base UI sends null when the option chosen before is no longer in the list.
              if (id === null && reason === "none") return;
              onChange(offered.find((group) => group.id === id) ?? null);
            }}
            readOnly={readOnly}
            items={options}
          >
            <SelectTrigger
              id="group"
              className="w-full"
              aria-describedby={isOffered ? undefined : REFUSED_ID}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          children
        )}
      </Field>
      <Consequence id={REFUSED_ID}>
        {isOffered ? null : t("game.form.groupTakesNoMoreGames")}
      </Consequence>
    </div>
  );
}

export function GroupFieldReadHere({
  askedGroupId,
  readAgainWhen,
  onRead,
  ...props
}: GroupFieldProps & ReadHereProps) {
  const t = useTranslations("common.pending");
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage(async (signal) => {
    const result = await readGroupsToAddTo({}, signal);
    if (result.kind === "loaded" && !signal.aborted) {
      onRead?.(result.data);
      const asked = result.data.find(({ id }) => id === askedGroupId);
      if (asked) props.onChange(asked);
    }
    return result;
  }, readAgainWhen);

  return (
    <GroupSelect groups={firstPage} {...props}>
      {failure ? (
        <LoadError
          headingId={LABEL_ID}
          onRetry={readAgain}
          isLoading={isReadingAgain}
          failure={failure}
          className="py-2"
        />
      ) : (
        <LoadingStatus loading label={t("loading")} />
      )}
    </GroupSelect>
  );
}
