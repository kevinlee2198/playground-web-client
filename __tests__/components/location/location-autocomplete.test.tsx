import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BOSTON_COMMON,
  BOSTON_COMMON_LINE,
  bostonCommon,
  found,
  searchAnswers,
} from "../../helpers/location-search";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock(
  "@/components/location/use-location-search",
  () => import("../../helpers/location-search"),
);

import type { PickedPlace } from "@/lib/place";
import { useState } from "react";
import { LocationAutocomplete } from "@/components/location/location-autocomplete";
import { Dialog, DialogContent } from "@/components/ui/dialog";

beforeEach(() => searchAnswers());

function field(readOnly: boolean) {
  return (
    <LocationAutocomplete
      near={null}
      value={null}
      onSelect={vi.fn()}
      onClear={vi.fn()}
      readOnly={readOnly}
    />
  );
}

it("offers no suggestion while it is read-only", () => {
  const { rerender } = renderWithMessages(field(false));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });
  expect(screen.getByRole("option", { name: BOSTON_COMMON_LINE })).toBeInTheDocument();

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
])("hands over the chosen place after $how", ({ choose }) => {
  const onSelect = vi.fn();
  renderWithMessages(
    <LocationAutocomplete near={null} value={null} onSelect={onSelect} onClear={vi.fn()} />,
  );
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });

  choose();

  expect(onSelect.mock.calls).toEqual([[bostonCommon]]);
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

it("closes the suggestions when the focus moves on", () => {
  renderWithMessages(
    <>
      {field(false)}
      <button>Next</button>
    </>,
  );
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });

  fireEvent.blur(screen.getByRole("combobox"), { relatedTarget: screen.getByRole("link", { name: /Geoapify/ }) });
  expect(screen.getByRole("listbox")).toBeInTheDocument();

  fireEvent.blur(screen.getByRole("combobox"), { relatedTarget: screen.getByRole("button", { name: "Next" }) });
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

describe("what a screen reader is told", () => {
  it.each([
    ["how many places were found", {}, "1 place found"],
    ["that nothing was found", { answer: found([]) }, "No results found"],
    ["that the map failed", { answer: found([bostonCommon], true) }, "Couldn't search the map"],
    [
      "nothing new while the next search runs after the map failed",
      { answer: found([], true), isPending: true },
      "Couldn't search the map",
    ],
  ])("is %s", (_what, answers, text) => {
    searchAnswers(answers);
    renderWithMessages(field(false));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });

    expect(screen.getByRole("status")).toHaveTextContent(text);
  });
});

it("offers only places with a point where games are looked for, and says so when none is left", () => {
  const withoutPoint = { ...bostonCommon, name: "Boston Garage", coordinates: null };
  searchAnswers({ answer: found([withoutPoint, bostonCommon]) });
  const { rerender } = renderWithMessages(field(false));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Boston" } });
  expect(screen.getAllByRole("option").map(({ textContent }) => textContent)).toEqual([
    BOSTON_COMMON_LINE,
  ]);

  searchAnswers({ answer: found([withoutPoint]) });
  rerender(field(false));
  expect(screen.getAllByRole("option").map(({ textContent }) => textContent)).toEqual([
    "No results found",
  ]);
});

it("takes no longer text than the search accepts where games are looked for", () => {
  renderWithMessages(field(false));
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "a".repeat(201) } });

  expect(screen.getByRole("combobox")).toHaveValue("a".repeat(200));
});

describe("where typed words are a place", () => {
  function PlaceField({ opened = null }: { opened?: PickedPlace | null }) {
    const [place, setPlace] = useState(opened);
    return (
      <>
        <LocationAutocomplete
          allowsTyped
          near={null}
          value={place}
          onSelect={setPlace}
          onClear={() => setPlace(null)}
        />
        <pre data-testid="place">{JSON.stringify(place)}</pre>
      </>
    );
  }

  const place = () => JSON.parse(screen.getByTestId("place").textContent!);

  function type(text: string) {
    fireEvent.change(screen.getByRole("combobox"), { target: { value: text } });
  }

  const options = () => screen.getAllByRole("option").map(({ textContent }) => textContent);

  it("asks for another kind of place than elsewhere", () => {
    renderWithMessages(
      <>
        <PlaceField />
        {field(false)}
      </>,
    );
    const texts = screen.getAllByRole("combobox").map((box) => box.getAttribute("placeholder"));
    expect(texts).toEqual(["Park, gym or address…", "Town, park or address…"]);
  });

  it.each([
    ["from the first letter", { answer: null }, "g", []],
    ["while the search runs", { answer: null, isPending: true }, "garage", ["Searching…"]],
    ["when nothing was found", { answer: found([]) }, "garage", ["No results found"]],
    [
      "when the map failed",
      { answer: found([], true) },
      "garage",
      ["Couldn't search the map"],
    ],
    [
      "when the map failed, below the places found without it",
      { answer: found([bostonCommon], true) },
      "garage",
      [BOSTON_COMMON_LINE, "Couldn't search the map"],
    ],
    ["below the results", {}, "garage", [BOSTON_COMMON_LINE]],
  ])("offers them as the last line %s", (_when, answers, text, above) => {
    searchAnswers(answers);
    renderWithMessages(<PlaceField />);
    type(text);

    expect(options()).toEqual([...above, `Use “${text}” as typed`]);
  });

  it("does not offer them elsewhere", () => {
    searchAnswers({ answer: found([]) });
    renderWithMessages(field(false));
    type("garage");

    expect(options()).toEqual(["No results found"]);
  });

  it("takes what the field shows, without a line being chosen", () => {
    renderWithMessages(<PlaceField />);
    type("Mike's garage");

    expect(place()).toEqual({ name: "Mike's garage" });
  });

  it("closes the list when the typed line is chosen with the keyboard", () => {
    renderWithMessages(<PlaceField />);
    type("Mike's garage");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("as typed");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("Mike's garage");
    expect(place()).toEqual({ name: "Mike's garage" });
  });

  it("keeps the marked line when the results arrive above it", () => {
    searchAnswers({ answer: null, isPending: true });
    const { rerender } = renderWithMessages(<PlaceField />);
    type("Boston");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });

    searchAnswers();
    rerender(<PlaceField />);
    expect(options()).toHaveLength(2);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });

    expect(place()).toEqual({ name: "Boston" });
  });

  it("closes the list on Enter when no line is marked", () => {
    renderWithMessages(<PlaceField />);
    type("Mike's garage");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(place()).toEqual({ name: "Mike's garage" });
  });

  it("leaves the keys to an input method while words are being composed", () => {
    renderWithMessages(<PlaceField />);
    type("とうきょう");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown", isComposing: true });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter", isComposing: true });

    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(place()).toEqual({ name: "とうきょう" });
  });

  it("keeps the typed words on Enter when a result only appeared under the mouse", () => {
    renderWithMessages(<PlaceField />);
    type("Mike's garage");
    fireEvent.mouseEnter(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });

    expect(place()).toEqual({ name: "Mike's garage" });
  });

  it("no longer has the picked place once its text was changed, and has it again when the change is undone", () => {
    renderWithMessages(<PlaceField />);
    type("Boston");
    fireEvent.mouseDown(screen.getByRole("option", { name: BOSTON_COMMON_LINE }));
    expect(screen.getByRole("combobox")).toHaveValue(BOSTON_COMMON);
    expect(place()).toEqual(bostonCommon);

    type("Boston Common, by the pond");
    expect(place()).toEqual({ name: "Boston Common, by the pond" });

    type(BOSTON_COMMON);
    expect(place()).toEqual(bostonCommon);

    type(`${BOSTON_COMMON} `);
    expect(place()).toEqual(bostonCommon);
  });

  it("has the stored place again when its text comes back after the typed line was chosen", () => {
    renderWithMessages(<PlaceField opened={bostonCommon} />);
    type(`${BOSTON_COMMON}x`);
    fireEvent.mouseDown(screen.getByRole("option", { name: /as typed$/ }));
    type(BOSTON_COMMON);

    expect(place()).toEqual(bostonCommon);
  });

  it.each(["", "   "])("has no place once the field is emptied to '%s'", (emptied) => {
    renderWithMessages(<PlaceField opened={bostonCommon} />);
    type(emptied);

    expect(place()).toBeNull();
  });

  it("offers a place used before that has no point", () => {
    searchAnswers({ answer: found([{ name: "The court behind the school" }]) });
    renderWithMessages(<PlaceField />);
    type("court");
    fireEvent.mouseDown(screen.getByRole("option", { name: "The court behind the school" }));

    expect(place()).toEqual({ name: "The court behind the school" });
  });

  it("takes no more letters than a name may have", () => {
    renderWithMessages(<PlaceField />);
    type("a".repeat(201));

    expect(screen.getByRole("combobox")).toHaveValue("a".repeat(200));
    expect(place().name).toHaveLength(200);
  });
});
