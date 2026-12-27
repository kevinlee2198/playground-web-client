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

it("credits OpenStreetMap under the results, outside the list of options", () => {
  renderWithMessages(field(false));
  expect(screen.queryByRole("link")).not.toBeInTheDocument();

  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });

  const credit = screen.getByRole("link", { name: "Addresses: © OpenStreetMap contributors" });
  expect(credit).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  expect(screen.getByRole("listbox")).not.toContainElement(credit);
});
