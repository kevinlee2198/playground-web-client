"use client";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { useId } from "react";

interface ChoiceCardRadioGroupProps<T extends string> {
  legend: string;
  options: ReadonlyArray<{ value: T; title: string; description: string }>;
  value: T;
  onChange: (value: T) => void;
  onBlur: () => void;
  disabled?: boolean;
}

export function ChoiceCardRadioGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  onBlur,
  disabled,
}: ChoiceCardRadioGroupProps<T>) {
  const id = useId();

  return (
    <FieldSet>
      <FieldLegend id={`${id}-legend`} variant="label">
        {legend}
      </FieldLegend>
      <RadioGroup
        aria-labelledby={`${id}-legend`}
        value={value}
        onValueChange={(v) => onChange(v as T)}
        onBlur={onBlur}
        disabled={disabled}
      >
        {options.map((option) => (
          <FieldLabel
            key={option.value}
            className={cn("cursor-pointer", disabled && "cursor-not-allowed")}
          >
            <Field orientation="horizontal" data-disabled={disabled || undefined}>
              <RadioGroupItem
                value={option.value}
                aria-labelledby={`${id}-${option.value}-title`}
                aria-describedby={`${id}-${option.value}-description`}
              />
              <FieldContent>
                <FieldTitle id={`${id}-${option.value}-title`}>
                  {option.title}
                </FieldTitle>
                <FieldDescription id={`${id}-${option.value}-description`}>
                  {option.description}
                </FieldDescription>
              </FieldContent>
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}
