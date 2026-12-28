import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useForm } from "@tanstack/react-form";
import { describe, expect, it } from "vitest";
import { FormComboboxField } from "@/components/ui/form-field";
import { renderWithMessages } from "../../helpers/render-with-messages";

const SPORTS = ["Not set", "Baseball", "Basketball", "Football", "Tennis"].map((label) => ({
  value: label.toUpperCase(),
  label,
}));

function SportForm() {
  const form = useForm({ defaultValues: { sport: "" } });
  return (
    <form.Field name="sport">
      {(field) => <FormComboboxField field={field} label="Sport" options={SPORTS} />}
    </form.Field>
  );
}

function renderBox() {
  renderWithMessages(<SportForm />);
  const box = screen.getByRole("combobox", { name: "Sport" });
  box.focus();
  return box;
}

function type(box: HTMLElement, value: string) {
  fireEvent.input(box, { target: { value }, inputType: "insertText" });
}

function press(box: HTMLElement, keys: string[]) {
  for (const key of keys) fireEvent.keyDown(box, { key });
}

async function shown() {
  const options = await screen.findAllByRole("option");
  return options.map(({ textContent }) => textContent);
}

describe("FormComboboxField", () => {
  it.each([
    ["Tennis", ["ArrowDown", "Enter"], "Tennis"],
    ["Tennis", ["Enter"], "Tennis"],
    ["ball", ["ArrowDown", "Enter"], "Basketball"],
    ["ball", ["Enter"], "Baseball"],
    ["not", ["Enter"], "Not set"],
  ])("typing %s, then %j, chooses %s", async (typed, keys, chosen) => {
    const box = renderBox();
    type(box, typed);
    await shown();
    press(box, keys);

    await waitFor(() => expect(box).toHaveValue(chosen));
  });

  it("shows only the entries that match what was typed", async () => {
    type(renderBox(), "ball");

    expect(await shown()).toEqual(["Baseball", "Basketball", "Football"]);
  });

  it("goes through the whole list with the arrow keys when nothing was typed", async () => {
    const box = renderBox();
    press(box, ["ArrowDown"]);
    expect(await shown()).toEqual(SPORTS.map(({ label }) => label));
    press(box, ["ArrowDown", "ArrowDown", "Enter"]);

    await waitFor(() => expect(box).toHaveValue("Basketball"));
  });
});
