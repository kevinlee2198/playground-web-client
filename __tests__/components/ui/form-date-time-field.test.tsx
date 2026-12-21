import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "@tanstack/react-form";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/en.json";
import { FormDateTimeField } from "@/components/ui/form-field";

const START = new Date(2026, 11, 16, 19, 13);

function StartDateForm({ onValue }: { onValue: (value: Date) => void }) {
  const form = useForm({ defaultValues: { startDate: START } });
  return (
    <form.Field
      name="startDate"
      listeners={{ onChange: ({ value }) => onValue(value) }}
    >
      {(field) => (
        <FormDateTimeField
          field={field}
          label="Start Date"
          timeLabel="Start Time"
          required
          placeholder="Pick a date"
        />
      )}
    </form.Field>
  );
}

function renderField() {
  const values: Date[] = [];
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="America/New_York">
      <StartDateForm onValue={(value) => values.push(value)} />
    </NextIntlClientProvider>,
  );
  return values;
}

describe("FormDateTimeField", () => {
  it("names the date button by its label and the chosen date", () => {
    renderField();

    expect(
      screen.getByRole("button", { name: /^Start Date ?\(required\) December 16, 2026 at 07:13 PM$/ }),
    ).toBeInTheDocument();
  });

  it("names the time input", () => {
    renderField();
    fireEvent.click(screen.getByRole("button", { name: /December 16, 2026/ }));

    expect(screen.getByLabelText("Start Time")).toHaveValue("19:13");
  });

  it("keeps the start date when the time is cleared", () => {
    const values = renderField();
    fireEvent.click(screen.getByRole("button", { name: /December 16, 2026/ }));

    fireEvent.change(screen.getByDisplayValue("19:13"), { target: { value: "" } });

    expect(values.every((value) => !Number.isNaN(value.getTime()))).toBe(true);
    expect(screen.getByRole("button", { name: /December 16, 2026/ })).toHaveTextContent(
      "December 16, 2026 at 07:13 PM",
    );
  });

  it("changes the time when a new one is typed", () => {
    const values = renderField();
    fireEvent.click(screen.getByRole("button", { name: /December 16, 2026/ }));

    fireEvent.change(screen.getByDisplayValue("19:13"), { target: { value: "08:30" } });

    expect(values.at(-1)).toEqual(new Date(2026, 11, 16, 8, 30));
  });
});
