import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "@tanstack/react-form";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import messages from "../../../messages/en.json";
import { FormDateTimeField } from "@/components/ui/form-field";

const START = "2026-12-16T19:13";

function StartDateForm({ start, onValue }: { start: string; onValue: (value: string) => void }) {
  const form = useForm({ defaultValues: { localStart: start } });
  return (
    <form.Field
      name="localStart"
      listeners={{ onChange: ({ value }) => onValue(value) }}
    >
      {(field) => (
        <FormDateTimeField
          field={field}
          label="Start Date"
          timeLabel="Start Time"
          required
        />
      )}
    </form.Field>
  );
}

function renderField(start = START) {
  const values: string[] = [];
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      <StartDateForm start={start} onValue={(value) => values.push(value)} />
    </NextIntlClientProvider>,
  );
  return values;
}

describe("FormDateTimeField", () => {
  it("names the date button by its label and the chosen date", () => {
    renderField();

    expect(
      screen.getByRole("button", { name: /^Start Date ?\(required\) December 16, 2026 at 7:13 PM$/ }),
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

    expect(values).toEqual([]);
    expect(screen.getByRole("button", { name: /December 16, 2026/ })).toHaveTextContent(
      "December 16, 2026 at 7:13 PM",
    );
  });

  it("changes only the time when a new one is typed", () => {
    const values = renderField();
    fireEvent.click(screen.getByRole("button", { name: /December 16, 2026/ }));

    fireEvent.change(screen.getByDisplayValue("19:13"), { target: { value: "08:30" } });

    expect(values).toEqual(["2026-12-16T08:30"]);
  });

  it("shows the hour and minute of a start with seconds, and keeps it whole when another day is picked", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const values = renderField("2026-12-16T19:13:30");
    fireEvent.click(screen.getByRole("button", { name: /December 16, 2026/ }));
    expect.soft(screen.getByLabelText("Start Time")).toHaveValue("19:13");

    fireEvent.click(screen.getByRole("button", { name: /December 3rd, 2026/ }));

    expect(values).toEqual(["2026-12-03T19:13:30"]);
  });

  it.each([
    ["Pacific/Kiritimati", -14 * 60],
    ["Pacific/Pago_Pago", 11 * 60],
  ])("changes only the day when another one is picked in %s", (timeZone, offset) => {
    vi.stubEnv("TZ", timeZone);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
    onTestFinished(() => {
      vi.useRealTimers();
      vi.unstubAllEnvs();
    });
    expect(new Date().getTimezoneOffset()).toBe(offset);
    const values = renderField();
    fireEvent.click(screen.getByRole("button", { name: /December 16, 2026/ }));
    expect(screen.getByRole("gridcell", { selected: true })).toHaveTextContent(/^16$/);

    fireEvent.click(screen.getByRole("button", { name: /December 3rd, 2026/ }));

    expect(values).toEqual(["2026-12-03T19:13"]);
  });
});
