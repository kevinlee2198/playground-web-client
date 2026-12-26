"use client";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import { FormSwitchField, FormTextField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PickleballScoringType } from "@/graphql/enums.generated";
import type { SportRule } from "@/lib/game-rules";
import type { AnyFieldApi } from "@tanstack/react-form";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

interface GameRulesSectionProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export function GameRulesSection({ open, onOpenChange, children }: GameRulesSectionProps) {
  const t = useTranslations();

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <CollapsibleTrigger render={<Button variant="link" type="button" className="px-0" />}>
        {t("game.rules.label")}
        <ChevronDown className="ml-1 h-4 w-4" />
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted className="space-y-4 pt-2">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

interface GameRuleFieldProps {
  field: AnyFieldApi;
  rule: SportRule;
  disabled: boolean;
}

export function GameRuleField({ field, rule, disabled }: GameRuleFieldProps) {
  const t = useTranslations();
  const label = t(`game.form.${rule.name}`);

  switch (rule.kind) {
    case "number":
      return <FormTextField field={field} label={label} type="number" disabled={disabled} />;
    case "switch":
      return <FormSwitchField field={field} label={label} disabled={disabled} />;
    case "choice": {
      const options = [
        { value: null, label: t("common.labels.notSet") },
        ...rule.choices.map((choice) => ({
          value: choice,
          label:
            typeof choice === "number"
              ? String(choice)
              : t(`game.metadata.scoringType.${choice}`),
        })),
      ];
      const selected = options.find(({ value }) => value === field.state.value);

      return (
        <Field>
          <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
          <Select<number | PickleballScoringType>
            value={selected?.value ?? null}
            onValueChange={(value) => field.handleChange(value ?? undefined)}
            disabled={disabled}
            items={options}
          >
            <SelectTrigger id={field.name} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.label} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      );
    }
  }
}
