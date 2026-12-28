"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { startTransition, useOptimistic } from "react";

interface SeasonSelectProps {
  seasons: { id: string; name: string }[];
  seasonId: string;
}

export function SeasonSelect({ seasons, seasonId }: SeasonSelectProps) {
  const t = useTranslations("leagues");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [chosenId, setChosenId] = useOptimistic(seasonId);

  function choose(id: string | null) {
    if (!id) return;
    const params = new URLSearchParams(searchParams);
    params.set("season", id);
    startTransition(() => {
      setChosenId(id);
      router.push(`${pathname}?${params}`);
    });
  }

  return (
    <Select
      value={chosenId}
      onValueChange={choose}
      items={seasons.map(({ id, name }) => ({ value: id, label: name }))}
    >
      <SelectTrigger aria-label={t("season")} className="max-w-full min-w-0">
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
  );
}
