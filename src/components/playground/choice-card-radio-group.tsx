"use client";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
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
  options: ReadonlyArray<{ value: T; title: string; description?: string }>;
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  error?: string;
}

export function ChoiceCardRadioGroup<T extends string>({
  legend,
  options,
  value,
  onChange,
  disabled,
  error,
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
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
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
                aria-describedby={
                  option.description ? `${id}-${option.value}-description` : undefined
                }
              />
              <FieldContent>
                <FieldTitle id={`${id}-${option.value}-title`} className="wrap-anywhere">
                  {option.title}
                </FieldTitle>
                {option.description ? (
                  <FieldDescription id={`${id}-${option.value}-description`}>
                    {option.description}
                  </FieldDescription>
                ) : null}
              </FieldContent>
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </FieldSet>
  );
}
