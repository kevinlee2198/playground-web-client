import { Input } from "@/components/ui/input";
import type { ComponentProps } from "react";

interface ScoreInputProps
  extends Omit<ComponentProps<typeof Input>, "type" | "min" | "value" | "onChange"> {
  value: number | null;
  onChange: (value: number | null) => void;
}

export function ScoreInput({ value, onChange, ...props }: ScoreInputProps) {
  return (
    <Input
      {...props}
      type="number"
      min={0}
      value={value ?? ""}
      onChange={({ target }) => onChange(target.value === "" ? null : Number(target.value))}
    />
  );
}
