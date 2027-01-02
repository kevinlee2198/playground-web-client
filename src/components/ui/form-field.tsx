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
import {
  formatCalendarDay,
  formatLocalDateTime,
  type GameDateFormatter,
  localDateTimeIn,
} from "@/lib/game-date";
import { cn } from "@/lib/utils";
import type { AnyFieldApi } from "@tanstack/react-form";
import { CalendarIcon, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";

export function toFieldErrors(errors: ReadonlyArray<unknown>) {
  return errors.map((e) => {
    if (e && typeof e === "object" && "message" in e) {
      return { message: String((e as { message: unknown }).message) };
    }
    return { message: String(e) };
  });
}

export function errorOf({ name, state: { meta } }: AnyFieldApi) {
  const isInvalid = (meta.isTouched && meta.errors.length > 0) || undefined;
  const id = `${name}-error`;

  return {
    isInvalid,
    controlProps: { "aria-invalid": isInvalid, "aria-describedby": isInvalid && id },
    sentence: isInvalid && <FieldError id={id} errors={toFieldErrors(meta.errors)} />,
  };
}

export function RequiredMark() {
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
  autoComplete?: string;
}

export function FormTextField({
  field,
  label,
  required,
  readOnly,
  placeholder,
  type,
  autoComplete,
}: FormTextFieldProps) {
  const error = errorOf(field);

  return (
    <Field data-invalid={error.isInvalid}>
      <FieldLabel htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Input
        id={field.name}
        name={field.name}
        type={type}
        autoComplete={autoComplete}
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
        {...error.controlProps}
      />
      {error.sentence}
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
  const error = errorOf(field);

  return (
    <Field data-invalid={error.isInvalid}>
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
        {...error.controlProps}
      />
      {footer}
      {error.sentence}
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
  const error = errorOf(field);

  return (
    <Field data-invalid={error.isInvalid}>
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
        <SelectTrigger id={field.name} className="w-full" {...error.controlProps}>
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
      {error.sentence}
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
  const error = errorOf(field);

  return (
    <Field data-invalid={error.isInvalid}>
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
          {...error.controlProps}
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
      {error.sentence}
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

interface DateFieldProps {
  field: AnyFieldApi;
  label: string;
  required?: boolean;
  readOnly?: boolean;
}

interface DayRange {
  earliest: Date;
  latest: Date;
}

interface CalendarFieldProps extends DateFieldProps {
  day: string;
  shownValue: (format: GameDateFormatter) => string;
  onDayPick: (day: string) => void;
  range?: DayRange;
  children?: ReactNode;
}

function CalendarField({
  field,
  label,
  required,
  readOnly,
  day,
  shownValue,
  onDayPick,
  range,
  children,
}: CalendarFieldProps) {
  const format = useFormatter();
  const isInBrowser = useViewerTimeZone() !== null;
  const [isOpen, setIsOpen] = useState(false);
  const shownDay = day ? new Date(`${day}T12:00`) : undefined;
  const error = errorOf(field);

  return (
    <Field data-invalid={error.isInvalid}>
      <FieldLabel id={`${field.name}-label`} htmlFor={field.name}>
        {label}
        {required && <RequiredMark />}
      </FieldLabel>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger
          render={
            <Button
              id={field.name}
              aria-labelledby={`${field.name}-label ${field.name}-value`}
              variant="outline"
              disabled={readOnly}
              focusableWhenDisabled
              className={cn(
                "w-full justify-start text-left font-normal",
                !day && "text-muted-foreground",
              )}
              {...error.controlProps}
            />
          }
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          <span id={`${field.name}-value`}>
            {isInBrowser ? shownValue(format) : null}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={shownDay}
            defaultMonth={shownDay ?? range?.earliest}
            startMonth={range?.earliest}
            endMonth={range?.latest}
            onSelect={(date) => {
              if (!date) return;
              onDayPick(localDateTimeIn(date, deviceTimeZone()).slice(0, 10));
              if (!children) setIsOpen(false);
            }}
            disabled={readOnly || (range && [{ before: range.earliest }, { after: range.latest }])}
            autoFocus
          />
          {children}
        </PopoverContent>
      </Popover>
      {error.sentence}
    </Field>
  );
}

interface FormDateTimeFieldProps extends DateFieldProps {
  timeLabel: string;
}

export function FormDateTimeField({ timeLabel, ...props }: FormDateTimeFieldProps) {
  const { field, readOnly } = props;
  const value: string = field.state.value;
  const day = value.slice(0, 10);

  return (
    <CalendarField
      {...props}
      day={day}
      shownValue={(format) => formatLocalDateTime(format, value)}
      onDayPick={(pickedDay) => field.handleChange(`${pickedDay}${value.slice(10)}`)}
    >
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
    </CalendarField>
  );
}

interface FormOptionalTimeFieldProps {
  field: AnyFieldApi;
  label: string;
  removeLabel: string;
  readOnly?: boolean;
}

export function FormOptionalTimeField({
  field,
  label,
  removeLabel,
  readOnly,
}: FormOptionalTimeFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const time: string | null = field.state.value;
  const error = errorOf(field);

  function remove() {
    const input = inputRef.current!;
    // WebKit keeps an unfinished time on the screen when "" replaces "".
    input.value = "00:00";
    input.value = "";
    field.handleChange("");
    input.focus();
  }

  return (
    <Field data-invalid={error.isInvalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id={field.name}
          name={field.name}
          type="time"
          // WebKit draws an empty time as "12:30 PM".
          className={cn("h-11", time === "" && "not-focus-within:text-transparent")}
          readOnly={readOnly}
          value={time ?? ""}
          onChange={({ target }) => field.handleChange(target.value)}
          onBlur={({ target }) => {
            field.handleChange(target.validity.badInput ? null : target.value);
          }}
          {...error.controlProps}
        />
        {time !== "" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="min-h-11 min-w-11"
            aria-label={removeLabel}
            disabled={readOnly}
            onClick={remove}
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {error.sentence}
    </Field>
  );
}

export function FormDayField(props: DateFieldProps & { range: DayRange }) {
  const t = useTranslations("common.labels");
  const { field } = props;
  const day: string = field.state.value;

  return (
    <CalendarField
      {...props}
      day={day}
      shownValue={(format) => (day ? formatCalendarDay(format, day) : t("pickDate"))}
      onDayPick={field.handleChange}
    />
  );
}

export function FormAddDayField(props: DateFieldProps & { range: DayRange }) {
  const t = useTranslations("common.labels");
  const { field } = props;
  const days: string[] = field.state.value;

  return (
    <CalendarField
      {...props}
      day=""
      shownValue={() => t("pickDate")}
      onDayPick={(day) => field.handleChange([...new Set([...days, day])].toSorted())}
    />
  );
}
