"use client";

import { ChoiceLoading } from "@/components/playground/choice-loading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLatestParams } from "@/hooks/use-latest-params";
import { useTranslations } from "next-intl";

interface SeasonSelectProps {
  seasons: { id: string; name: string }[];
  seasonId: string;
}

export function SeasonSelect({ seasons, seasonId }: SeasonSelectProps) {
  const t = useTranslations("leagues");
  const { latestParams, changeParams } = useLatestParams();
  const chosen = latestParams.get("season") || seasonId;

  return (
    <div className="flex max-w-full items-center gap-2">
      <Select
        value={chosen}
        onValueChange={(season) => {
          if (season !== chosen) changeParams({ season, when: null });
        }}
        items={seasons.map(({ id, name }) => ({ value: id, label: name }))}
      >
        <SelectTrigger aria-label={t("season")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {seasons.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ChoiceLoading />
    </div>
  );
}
