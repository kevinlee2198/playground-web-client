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

const LABEL_ID = "group-label";

interface GroupFieldProps {
  value: GroupToAddToFragment | null;
  onChange: (group: GroupToAddToFragment | null) => void;
  readOnly: boolean;
}

export function GroupField({
  groups,
  ...props
}: GroupFieldProps & { groups: GroupToAddToFragment[] | null }) {
  return groups ? <GroupSelect groups={groups} {...props} /> : <GroupFieldReadHere {...props} />;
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

  const isStillOffered = !value || groups?.some(({ id }) => id === value.id);
  const offered = isStillOffered ? (groups ?? []) : [value, ...(groups ?? [])];
  const options = [
    { value: null, label: t("common.labels.none") },
    ...offered.map(({ id, name }) => ({ value: id, label: name })),
  ];

  return (
    <Field>
      <FieldLabel id={LABEL_ID} htmlFor="group">
        {t("game.form.group")}
      </FieldLabel>
      {groups ? (
        <Select<string>
          value={value?.id ?? null}
          onValueChange={(id) => onChange(offered.find((group) => group.id === id) ?? null)}
          readOnly={readOnly}
          items={options}
        >
          <SelectTrigger id="group" className="w-full">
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
  );
}

export function GroupFieldReadHere({
  readAgainWhen,
  ...props
}: GroupFieldProps & { readAgainWhen?: number }) {
  const t = useTranslations("common.pending");
  const { firstPage, failure, isReadingAgain, readAgain } = useFirstPage(
    (signal) => readGroupsToAddTo({}, signal),
    readAgainWhen,
  );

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
