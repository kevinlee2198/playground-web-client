import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/components/location/use-location-search", () => ({
  useLocationSearch: () => ({
    suggestions: [
      {
        id: "boston",
        displayName: "Boston, USA",
        address: { city: "Boston", country: "USA" },
        coordinates: { latitude: 42.36, longitude: -71.06 },
      },
    ],
    isLoading: false,
    error: null,
    hasSearched: true,
    search: vi.fn(),
    clearSuggestions: vi.fn(),
  }),
}));

import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Dialog, DialogContent } from "@/components/ui/dialog";

function field(disabled: boolean) {
  return (
    <LocationAutocomplete value={null} onSelect={vi.fn()} onClear={vi.fn()} disabled={disabled} />
  );
}

it("offers no suggestion while it is disabled", () => {
  const { rerender } = renderWithMessages(field(false));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });
  expect(screen.getByRole("option", { name: "Boston, USA" })).toBeInTheDocument();

  rerender(field(true));

  expect(screen.queryByRole("option")).not.toBeInTheDocument();
});

it.each([
  { how: "a click", choose: () => fireEvent.mouseDown(screen.getByRole("option")) },
  {
    how: "the keyboard",
    choose: () => {
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    },
  },
])("hands over the chosen address after $how", ({ choose }) => {
  const onSelect = vi.fn();
  renderWithMessages(<LocationAutocomplete value={null} onSelect={onSelect} onClear={vi.fn()} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });

  choose();

  expect(onSelect.mock.calls).toEqual([
    [
      {
        displayName: "Boston, USA",
        address: { city: "Boston", country: "USA" },
        coordinates: { latitude: 42.36, longitude: -71.06 },
      },
    ],
  ]);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

it("credits OpenStreetMap and Geoapify under the results, outside the list of options", () => {
  renderWithMessages(field(false));
  expect(screen.queryByRole("link")).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });

  const credits = screen.getAllByRole("link");
  expect(credits.map((credit) => [credit.textContent, credit.getAttribute("href")])).toEqual([
    ["Addresses: © OpenStreetMap contributors", "https://www.openstreetmap.org/copyright"],
    ["Powered by Geoapify", "https://www.geoapify.com/"],
  ]);
  for (const credit of credits) {
    expect(screen.getByRole("listbox")).not.toContainElement(credit);
  }
});

it.each([
  { name: "the field", focusable: () => screen.getByRole("combobox") },
  { name: "the OpenStreetMap link", focusable: () => screen.getByRole("link", { name: /OpenStreetMap/ }) },
  { name: "the Geoapify link", focusable: () => screen.getByRole("link", { name: /Geoapify/ }) },
])("closes only the suggestions on Escape from $name", ({ focusable }) => {
  const onOpenChange = vi.fn();
  renderWithMessages(
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>{field(false)}</DialogContent>
    </Dialog>,
  );
  const input = screen.getByRole("combobox");
  fireEvent.change(input, { target: { value: "Boston" } });
  const focused = focusable();
  focused.focus();

  fireEvent.keyDown(focused, { key: "Escape" });

  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(input).toHaveFocus();
  expect(onOpenChange).not.toHaveBeenCalled();
});
