import { describe, it, expect, vi } from "vitest";
import { screen, fireEvent, waitFor, within } from "@testing-library/react";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { MeasurementUnit, SportType } from "@/graphql/enums.generated";

const { mockUpdatePreferences, mockToastAdd } = vi.hoisted(() => ({
  mockUpdatePreferences: vi.fn(),
  mockToastAdd: vi.fn(),
}));

vi.mock("@/app/[locale]/settings/actions", () => ({
  updatePreferences: mockUpdatePreferences,
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { add: mockToastAdd },
}));

import { GamesSettingsForm } from "@/app/[locale]/settings/games/games-settings-form";

function submitWithChange() {
  const { container } = renderWithMessages(
    <GamesSettingsForm measurementUnit={MeasurementUnit.METRIC} preferredSports={[]} />,
  );
  fireEvent.click(screen.getAllByRole("button", { pressed: false })[0]);
  fireEvent.submit(container.querySelector("form")!);
}

describe("GamesSettingsForm server errors", () => {
  it("shows an inline error on the field named by InvalidInputError", async () => {
    mockUpdatePreferences.mockResolvedValue({
      success: false,
      errorType: "InvalidInputError",
      message: "m",
      field: "measurementUnit",
      code: "NULL_NOT_ALLOWED",
    });

    submitWithChange();

    expect(await screen.findByText("This value couldn't be saved. Check it and try again.")).toBeTruthy();
    expect(mockToastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Failed to save settings" }),
    );
  });

  it("calls updatePreferences again when Save is pressed without editing", async () => {
    mockUpdatePreferences.mockResolvedValue({
      success: false,
      errorType: "InvalidInputError",
      message: "m",
      field: "measurementUnit",
      code: "NULL_NOT_ALLOWED",
    });
    const { container } = renderWithMessages(
      <GamesSettingsForm measurementUnit={MeasurementUnit.METRIC} preferredSports={[]} />,
    );
    fireEvent.click(screen.getAllByRole("button", { pressed: false })[0]);
    fireEvent.submit(container.querySelector("form")!);
    await screen.findByText("This value couldn't be saved. Check it and try again.");

    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledTimes(2));
  });

  it("falls back to toast only when field is null", async () => {
    mockUpdatePreferences.mockResolvedValue({
      success: false,
      errorType: "GRAPHQL_ERROR",
      message: "m",
      field: null,
      code: null,
    });

    submitWithChange();

    await waitFor(() =>
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Failed to save settings" }),
      ),
    );
    expect(screen.queryByText("This value couldn't be saved. Check it and try again.")).toBeNull();
  });
});

it("offers every sport by its name", () => {
  renderWithMessages(
    <GamesSettingsForm measurementUnit={MeasurementUnit.METRIC} preferredSports={["TENNIS"]} />,
  );

  const sports = screen.getByRole("group", { name: "Preferred sports" });
  expect(
    within(sports).getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["Baseball", "Basketball", "Football", "Tennis", "Pickleball", "Volleyball"]);
  expect(within(sports).getByRole("button", { pressed: true })).toHaveTextContent("Tennis");
});

it("keeps a preferred sport the app does not know when another one is picked, and does not show it", async () => {
  mockUpdatePreferences.mockReset().mockResolvedValue({ success: true });
  const cricket = "CRICKET" as SportType;
  const { container } = renderWithMessages(
    <GamesSettingsForm measurementUnit={MeasurementUnit.METRIC} preferredSports={[cricket]} />,
  );
  expect(container).not.toHaveTextContent("CRICKET");

  fireEvent.click(screen.getByRole("button", { name: "Tennis" }));
  fireEvent.submit(container.querySelector("form")!);

  await waitFor(() =>
    expect(mockUpdatePreferences).toHaveBeenCalledExactlyOnceWith({
      preferredSports: [cricket, SportType.TENNIS],
    }),
  );
});

it("shows no measurement unit the app does not know, and saves the sports without sending one", async () => {
  mockUpdatePreferences.mockReset().mockResolvedValue({ success: true });
  const { container } = renderWithMessages(
    <GamesSettingsForm measurementUnit={"NAUTICAL" as MeasurementUnit} preferredSports={[]} />,
  );
  expect(container).not.toHaveTextContent("NAUTICAL");

  fireEvent.click(screen.getByRole("button", { name: "Tennis" }));
  fireEvent.submit(container.querySelector("form")!);

  await waitFor(() =>
    expect(mockUpdatePreferences).toHaveBeenCalledExactlyOnceWith({
      preferredSports: [SportType.TENNIS],
    }),
  );
});
