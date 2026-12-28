import { act, fireEvent, screen } from "@testing-library/react";
import { type AnyFieldApi, useForm } from "@tanstack/react-form";
import type { ReactNode } from "react";
import { expect, it } from "vitest";
import {
  FormComboboxField,
  FormDateTimeField,
  FormSelectField,
  FormTextareaField,
  FormTextField,
} from "@/components/ui/form-field";
import { renderWithMessages } from "../../helpers/render-with-messages";

function RefusedForm({ value, children }: { value: string; children: (field: AnyFieldApi) => ReactNode }) {
  const form = useForm({ defaultValues: { answer: value } });
  return (
    <>
      <form.Field name="answer" validators={{ onChange: () => "Choose another one" }}>
        {children}
      </form.Field>
      <button onClick={() => form.validateAllFields("change")}>Check</button>
    </>
  );
}

const options = [{ value: "a", label: "A" }];

it.each<[string, "textbox" | "combobox" | "button", string, (field: AnyFieldApi) => ReactNode]>([
  ["text field", "textbox", "", (field) => <FormTextField field={field} label="Answer" />],
  ["text area", "textbox", "", (field) => <FormTextareaField field={field} label="Answer" />],
  ["select", "combobox", "a", (field) => <FormSelectField field={field} label="Answer" options={options} />],
  ["searchable list", "combobox", "a", (field) => <FormComboboxField field={field} label="Answer" options={options} />],
  [
    "date",
    "button",
    "2026-12-16T19:13",
    (field) => <FormDateTimeField field={field} label="Answer" timeLabel="Time" />,
  ],
])("a refused %s is marked and described by its error", async (_what, role, value, children) => {
  renderWithMessages(<RefusedForm value={value}>{children}</RefusedForm>);
  const control = screen.getByRole(role, { name: /^Answer/ });
  expect(control).not.toHaveAttribute("aria-invalid", "true");
  expect(control).not.toHaveAccessibleDescription();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check" })));

  expect(control).toHaveAttribute("aria-invalid", "true");
  expect(control).toHaveAccessibleDescription("Choose another one");
});
