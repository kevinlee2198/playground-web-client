import { render, screen } from "@testing-library/react";
import { useForm } from "@tanstack/react-form";
import { expect, it } from "vitest";
import { FormSelectField } from "@/components/ui/form-field";

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function ThemeForm() {
  const form = useForm({ defaultValues: { theme: "dark" } });
  return (
    <form.Field name="theme">
      {(field) => <FormSelectField field={field} label="Theme" options={THEMES} />}
    </form.Field>
  );
}

it("names the select by its label", () => {
  render(<ThemeForm />);

  expect(screen.getByRole("combobox", { name: "Theme" })).toHaveTextContent("Dark");
});
