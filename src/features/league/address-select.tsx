"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLatestParams } from "@/hooks/use-latest-params";

interface AddressSelectProps {
  param: "season" | "division";
  clears?: Record<string, null>;
  label: string;
  choices: { id: string; name: string }[];
  shownId: string;
}

export function AddressSelect({ param, clears, label, choices, shownId }: AddressSelectProps) {
  const { latestParams, changeParams } = useLatestParams();
  const asked = latestParams.get(param);
  const chosen = choices.find(({ id }) => id === asked)?.id ?? shownId;

  return (
    <Select
      value={chosen}
      onValueChange={(id) => {
        if (id !== chosen) changeParams({ [param]: id, ...clears });
      }}
      items={choices.map(({ id, name }) => ({ value: id, label: name }))}
    >
      <SelectTrigger aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {choices.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
