import { Tooltip } from "@base-ui/react/tooltip";
import { createActiveCellStore } from "@/features/stats/stats-grid/active-cell";
import { gridLayout } from "@/features/stats/stats-grid/grid-layout";
import { StatsGridRow } from "@/features/stats/stats-grid/stats-grid-row";
import { STAT_CATEGORIES, type StatCategoryKey, type StatsFragment } from "@/features/stats/categories";
import type { StatsDefinition } from "@/features/stats/definition";
import { act, fireEvent, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import type { MockUserRef } from "../../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import { statEntryOf, StatsProviders, storeOf } from "../../../helpers/sortable-stats-grid";

function player(id: string, displayName: string): MockUserRef {
  return { __typename: "User", id, displayName, username: id, profilePicture: null };
}

const maya = player("1", "Maya Lee");
const noor = player("2", "Noor Aziz");

function assistsOf(assists: number, version = 1) {
  return { ...mockBasketballStatsRow({ version, assists }), user: maya };
}

function setUp(category: StatCategoryKey = "BASKETBALL", canEdit = true) {
  const store = storeOf({ BASKETBALL: [assistsOf(7)] });
  const statEntry = statEntryOf(store, [maya, noor]);
  const enter = vi.spyOn(statEntry, "enter");
  const activeCell = createActiveCellStore({ rowKey: maya.id, targetId: "assists" });
  const definition = STAT_CATEGORIES[category].definition as StatsDefinition<StatsFragment<StatCategoryKey>>;
  const targets = gridLayout(definition).targets.map((each) => ({ ...each, name: each.id }));
  renderWithMessages(
    <StrictMode>
      <StatsProviders store={store} statEntry={statEntry}>
        <table role="grid">
          <tbody>
            {[maya, noor].map((each) => (
              <StatsGridRow
                key={each.id}
                category={category}
                player={each}
                isYou={false}
                canEdit={canEdit}
                targets={targets}
                best=""
                activeCell={activeCell}
                tooltip={Tooltip.createHandle()}
                problemId="sentence"
              />
            ))}
          </tbody>
        </table>
      </StatsProviders>
    </StrictMode>,
  );
  return {
    activeCell,
    enter,
    edit: (user: MockUserRef, targetId = "assists", text: string | null = null) =>
      act(() => activeCell.edit({ rowKey: user.id, targetId }, text)),
    event: (assists: number) => act(() => store.swap({ BASKETBALL: [assistsOf(assists, 2)] })),
    enterElsewhere: (field: string, value: number) =>
      act(() => statEntry.enter(category, maya.id, field, value)),
  };
}

function field(name: RegExp = /^Maya Lee, assists/) {
  return screen.getByRole<HTMLInputElement>("textbox", { name });
}

function cell(name: RegExp = /^Maya Lee, assists/) {
  return screen.getByRole("gridcell", { name });
}

function type(text: string, into = field()) {
  fireEvent.change(into, { target: { value: text } });
}

function leave() {
  act(() => screen.getByRole("rowheader", { name: "Noor Aziz" }).focus());
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

it("opens at once with the number shown, or with the text it is given, ready to type after it", () => {
  const { activeCell } = setUp();

  act(() => {
    activeCell.edit({ rowKey: maya.id, targetId: "assists" }, null);
    expect(field()).toHaveFocus();
  });
  expect(field()).toHaveValue("7");
  expect(field().selectionStart).toBe(1);
  expect(activeCell.openCell()).toEqual({ rowKey: maya.id, targetId: "assists" });

  act(() => activeCell.edit({ rowKey: noor.id, targetId: "assists" }, "4"));
  expect(field(/^Noor Aziz/)).toHaveValue("4");
  expect(field(/^Noor Aziz/).selectionStart).toBe(1);
});

it("opens with an entered number, as it is typed and not as the grid prints it", () => {
  const { edit, enterElsewhere } = setUp("BASEBALL_PITCHING");
  enterElsewhere("inningsPitched", 6);

  edit(maya, "inningsPitched");

  expect(field(/^Maya Lee/)).toHaveValue("6");
});

it.each<[string, StatCategoryKey, string, boolean]>([
  ["a yes/no stat", "BASEBALL_PITCHING", "win", true],
  ["a worked-out stat", "BASKETBALL", "points", true],
  ["a row that cannot be edited", "BASKETBALL", "assists", false],
])("opens no field for %s", (_what, category, targetId, canEdit) => {
  const { edit } = setUp(category, canEdit);

  edit(maya, targetId);

  expect(screen.queryByRole("textbox")).toBeNull();
});

it.each([
  ["12", 12],
  ["", null],
])("enters %j on leaving, once", (text, value) => {
  const { edit, enter, activeCell } = setUp();
  edit(maya);

  type(text);
  expect(enter).not.toHaveBeenCalled();
  leave();

  expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "assists", value]]);
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(activeCell.openCell()).toBeNull();
});

it.each([
  ["nothing was typed", null],
  ["the same number was typed", "07"],
])("enters nothing when %s, also when the server's number changed meanwhile", (_what, text) => {
  const { edit, enter, event } = setUp();
  edit(maya);
  event(9);

  if (text !== null) type(text);
  leave();

  expect(enter).not.toHaveBeenCalled();
  expect(cell()).toHaveTextContent(/^9$/);
});

it("enters nothing for a text that is no number yet", () => {
  const { edit, enter } = setUp("FOOTBALL_OFFENSIVE");
  edit(maya, "passingYards", "-");

  leave();

  expect(enter).not.toHaveBeenCalled();
});

it("enters nothing when it was closed before leaving", () => {
  const { edit, enter, activeCell } = setUp();
  edit(maya);
  type("12");

  act(() => {
    activeCell.stopEditing({ rowKey: maya.id, targetId: "assists" });
    cell().focus();
  });

  expect(enter).not.toHaveBeenCalled();
  expect(cell()).toHaveTextContent(/^7$/);
});

it("gives the next field the focus before the old one is gone", () => {
  const { edit, enter } = setUp();
  edit(maya);
  type("12");
  const old = field();
  const focused: { name: string | null; oldIsThere: boolean }[] = [];
  const listen = ({ target }: FocusEvent) =>
    focused.push({
      name: (target as Element).getAttribute("aria-label"),
      oldIsThere: old.isConnected,
    });
  document.addEventListener("focusin", listen);

  edit(noor);

  document.removeEventListener("focusin", listen);
  expect(focused).toEqual([{ name: "Noor Aziz, assists, no value", oldIsThere: true }]);
  expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "assists", 12]]);
  expect(old).not.toBeInTheDocument();
  expect(field(/^Noor Aziz/)).toHaveFocus();
});

it("stays open when the window loses the focus", () => {
  const { edit, enter } = setUp();
  edit(maya);
  type("1");

  fireEvent.blur(field());

  expect(enter).not.toHaveBeenCalled();
  expect(field()).toHaveValue("1");
});

it("an event does not touch the text", () => {
  const { edit, event } = setUp();
  edit(maya);

  event(9);

  expect(field(/^Maya Lee, assists, 9$/)).toHaveValue("7");
});

it.each<[string, StatCategoryKey, string, string, string, string]>([
  ["a count", "BASKETBALL", "steals", "-1.x5", "15", "numeric"],
  ["yards", "FOOTBALL_OFFENSIVE", "passingYards", "\u22121.x5", "-15", "text"],
  ["innings", "BASEBALL_PITCHING", "inningsPitched", "-6,x1", "6.1", "decimal"],
])("keeps only what the stat takes: %s", (_kind, category, targetId, typed, kept, inputMode) => {
  const { edit } = setUp(category);
  edit(maya, targetId);

  type(typed, field(/^Maya Lee/));

  expect(field(/^Maya Lee/)).toHaveValue(kept);
  expect(field(/^Maya Lee/)).toHaveAttribute("inputmode", inputMode);
});

it("keeps the cursor in its place when a character is left out", () => {
  const { edit } = setUp();
  edit(maya, "assists", "12");
  const input = field();

  fireEvent.change(input, { target: { value: "1x2", selectionStart: 2 } });

  expect(input).toHaveValue("12");
  expect(input.selectionStart).toBe(1);
});

it("the cell of an open field is not a stop for Tab", () => {
  const { edit } = setUp();
  expect(cell()).toHaveAttribute("tabindex", "0");

  edit(maya);
  expect(cell()).toHaveAttribute("tabindex", "-1");

  leave();
  expect(cell()).toHaveAttribute("tabindex", "0");
});

it("ties the field to the sentence of the rule its number breaks", () => {
  const { edit, enterElsewhere } = setUp();
  edit(maya);
  expect(field()).not.toHaveAttribute("aria-invalid");
  expect(field()).not.toHaveAttribute("aria-describedby");

  enterElsewhere("assists", 1000);

  expect(field()).toHaveAttribute("aria-invalid", "true");
  expect(field()).toHaveAttribute("aria-describedby", "sentence");
});
