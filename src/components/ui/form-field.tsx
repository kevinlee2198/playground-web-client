"use client";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { deviceTimeZone, useViewerTimeZone } from "@/hooks/use-viewer-time-zone";
import { formatLocalDateTime, localDateTimeIn } from "@/lib/game-date";
import type { AnyFieldApi } from "@tanstack/react-form";
import { CalendarIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

export function toFieldErrors(errors: ReadonlyArray<unknown>) {
  return errors.map((e) => {
    if (e && typeof e === "object" && "message" in e) {
      return { message: String((e as { message: unknown }).message) };
    }
    return { message: String(e) };
  });
}

function RequiredMark() {
  const t = useTranslations("common.labels");

  return (
    <>
      <span className="ml-1 text-destructive" aria-hidden="true">*</span>
      <span className="sr-only"> {t("required")}</span>
    </>
  );
}

interface FormTextFieldProps {
  field: AnyFieldApi;
  label: string;
  required?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  type?: string;
}

export function FormTextField({
  field,
  label,
  required,
  readOnly,
  placeholder,
  type,
}: FormTextFieldProps) {
  const isInvalid =
    (field.state.meta.isTouched && field.state.meta.errors.length > 0) || undefined;
  const errorId = `${field.name}-error`;

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Input
        id={field.name}
        name={field.name}
        type={type}
        value={Number.isNaN(field.state.value) ? "" : (field.state.value ?? "")}
        onBlur={field.handleBlur}
        onChange={({ target }) => {
          if (type === "number") {
            const isEmpty = target.value === "" && !target.validity.badInput;
            field.handleChange(isEmpty ? undefined : target.valueAsNumber);
          } else {
            field.handleChange(target.value);
          }
        }}
        readOnly={readOnly}
        placeholder={placeholder}
        aria-invalid={isInvalid}
        aria-describedby={isInvalid && errorId}
      />
      {isInvalid && (
        <FieldError id={errorId} errors={toFieldErrors(field.state.meta.errors)} />
      )}
    </Field>
  );
}

interface FormTextareaFieldProps {
  field: AnyFieldApi;
  label: string;
  readOnly?: boolean;
  placeholder?: string;
  rows?: number;
  footer?: ReactNode;
}

export function FormTextareaField({
  field,
  label,
  readOnly,
  placeholder,
  rows,
  footer,
}: FormTextareaFieldProps) {
  return (
    <Field
      data-invalid={
        field.state.meta.isTouched && field.state.meta.errors.length > 0
          ? true
          : undefined
      }
    >
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <Textarea
        id={field.name}
        name={field.name}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(e) => field.handleChange(e.target.value)}
        readOnly={readOnly}
        placeholder={placeholder}
        rows={rows}
      />
      {footer}
      {field.state.meta.isTouched && (
        <FieldError errors={toFieldErrors(field.state.meta.errors)} />
      )}
    </Field>
  );
}

export function selectedOptionValue<T>(
  options: { value: T }[],
  value: unknown,
): T | null {
  return options.find((option) => option.value === value)?.value ?? null;
}

interface FormSelectFieldProps {
  field: AnyFieldApi;
  label: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  options: { value: string; label: string }[];
}

export function FormSelectField({
  field,
  label,
  required,
  disabled,
  placeholder,
  options,
}: FormSelectFieldProps) {
  return (
    <Field
      data-invalid={
        field.state.meta.isTouched && field.state.meta.errors.length > 0
          ? true
          : undefined
      }
    >
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Select
        value={selectedOptionValue(options, field.state.value)}
        onValueChange={(val) => {
          field.handleChange(val);
          field.handleBlur();
        }}
        disabled={disabled}
        items={options}
      >
        <SelectTrigger id={field.name} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {field.state.meta.isTouched && (
        <FieldError errors={toFieldErrors(field.state.meta.errors)} />
      )}
    </Field>
  );
}

interface FormComboboxFieldProps {
  field: AnyFieldApi;
  label: string;
  required?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  options: { value: string; label: string }[];
}

export function FormComboboxField({
  field,
  label,
  required,
  readOnly,
  placeholder,
  options,
}: FormComboboxFieldProps) {
  const t = useTranslations("common.labels");
  const selectedOption =
    options.find((opt) => opt.value === field.state.value) ?? null;

  const isInvalid =
    (field.state.meta.isTouched && field.state.meta.errors.length > 0) || undefined;
  const errorId = `${field.name}-error`;

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Combobox
        value={selectedOption}
        onValueChange={(val) => {
          if (val?.value === field.state.value) return;
          field.handleChange(val?.value ?? null);
          field.handleBlur();
        }}
        readOnly={readOnly}
        items={options}
        autoHighlight
      >
        <ComboboxInput
          id={field.name}
          placeholder={placeholder}
          aria-invalid={isInvalid}
          aria-describedby={isInvalid && errorId}
          showClear
          showTrigger
        />
        <ComboboxContent>
          <ComboboxEmpty>{t("noResults")}</ComboboxEmpty>
          <ComboboxList>
            {(opt: (typeof options)[number]) => (
              <ComboboxItem key={opt.value} value={opt}>
                {opt.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      {isInvalid && (
        <FieldError id={errorId} errors={toFieldErrors(field.state.meta.errors)} />
      )}
    </Field>
  );
}

interface FormSwitchFieldProps {
  field: AnyFieldApi;
  label: string;
  readOnly?: boolean;
}

export function FormSwitchField({
  field,
  label,
  readOnly,
}: FormSwitchFieldProps) {
  return (
    <Field orientation="horizontal">
      <Switch
        id={field.name}
        checked={field.state.value ?? false}
        onCheckedChange={(checked) => field.handleChange(checked)}
        readOnly={readOnly}
      />
      <div>
        <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      </div>
    </Field>
  );
}

interface FormDateTimeFieldProps {
  field: AnyFieldApi;
  label: string;
  timeLabel: string;
  required?: boolean;
  readOnly?: boolean;
}

export function FormDateTimeField({
  field,
  label,
  timeLabel,
  required,
  readOnly,
}: FormDateTimeFieldProps) {
  const format = useFormatter();
  const isInBrowser = useViewerTimeZone() !== null;
  const value: string = field.state.value;
  const day = value.slice(0, 10);
  const shownDay = new Date(`${day}T12:00`);

  return (
    <Field
      data-invalid={
        field.state.meta.isTouched && field.state.meta.errors.length > 0
          ? true
          : undefined
      }
    >
      <FieldLabel id={`${field.name}-label`} htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              id={field.name}
              aria-labelledby={`${field.name}-label ${field.name}-value`}
              variant="outline"
              disabled={readOnly}
              focusableWhenDisabled
              className="w-full justify-start text-left font-normal"
            />
          }
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          <span id={`${field.name}-value`}>
            {isInBrowser ? formatLocalDateTime(format, value) : null}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={shownDay}
            defaultMonth={shownDay}
            onSelect={(date) => {
              if (!date) return;
              const pickedDay = localDateTimeIn(date, deviceTimeZone()).slice(0, 10);
              field.handleChange(`${pickedDay}${value.slice(10)}`);
            }}
            disabled={readOnly}
            autoFocus
          />
          <div className="border-t p-3">
            <Input
              type="time"
              aria-label={timeLabel}
              readOnly={readOnly}
              value={value.slice(11, 16)}
              onChange={(e) => {
                if (!e.target.value) return;
                field.handleChange(`${day}T${e.target.value}`);
              }}
            />
          </div>
        </PopoverContent>
      </Popover>
      {field.state.meta.isTouched && (
        <FieldError errors={toFieldErrors(field.state.meta.errors)} />
      )}
    </Field>
  );
}
