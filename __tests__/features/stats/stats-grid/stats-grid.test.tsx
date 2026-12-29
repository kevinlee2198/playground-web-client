import type { StatsViewer } from "@/features/stats/stats-grid/rows";
import { StatsGrid } from "@/features/stats/stats-grid/stats-grid";
import { StatsGridRow } from "@/features/stats/stats-grid/stats-grid-row";
import type { SendStats } from "@/features/stats/stats-grid/stat-entry";
import { createActiveCellStore } from "@/features/stats/stats-grid/active-cell";
import { gridLayout } from "@/features/stats/stats-grid/grid-layout";
import { baseballPitchingStatsDefinition } from "@/features/stats/baseball";
import { basketballStatsDefinition } from "@/features/stats/basketball";
import type { BasketballStatsRowFragment } from "@/features/stats/basketball.generated";
import type { StatCategoryKey, StatsRows } from "@/features/stats/categories";
import type { UserRef } from "@/lib/types/game";
import type { UserStatsRow } from "@/features/stats/base";
import { Tooltip } from "@base-ui/react/tooltip";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mockBaseballPitchingStatsRow,
  mockBasketballStatsRow,
  mockTennisStatsRow,
} from "../../../../tests/fixtures/mock-data/game-stats";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import {
  SortableGrid,
  SortableStatsGrid,
  type SortableStatsGridProps,
  statEntryOf,
  StatsProviders,
  storeOf,
} from "../../../helpers/sortable-stats-grid";

type BasketballRow = UserStatsRow<BasketballStatsRowFragment>;
type GridProps = SortableStatsGridProps<BasketballStatsRowFragment>;

const WATCHER: StatsViewer = { userId: null, enterStats: false, enterOwnStats: false };
const STAFF: StatsViewer = { ...WATCHER, enterStats: true };

function player(id: string, displayName: string): UserRef {
  return { __typename: "User", id, displayName, username: id, profilePicture: null };
}

const maya = player("1", "Maya Lee");
const noor = player("2", "Noor Aziz");
const omar = player("3", "Omar Diaz");

function statsOf(user: UserRef, values: Partial<BasketballRow> = {}): BasketballRow {
  return { ...mockBasketballStatsRow(values), id: `row-${user.id}`, user };
}

const STATS = [
  statsOf(maya, { points: 10, totalRebounds: 4, freeThrowsMade: 3, freeThrowsAttempted: 5 }),
  statsOf(noor, { points: 30, totalRebounds: 2 }),
  statsOf(omar, { points: 20, turnovers: 6 }),
];

function gridElement(props: Partial<GridProps> = {}) {
  return (
    <>
      <p id="team">Home</p>
      <SortableStatsGrid
        definition={basketballStatsDefinition}
        labelledBy="team"
        players={[maya, noor, omar]}
        onlyGuests={false}
        stats={STATS}
        viewer={WATCHER}
        {...props}
      />
    </>
  );
}

function renderGrid(props: Partial<GridProps> = {}) {
  const { rerender } = renderWithMessages(gridElement(props));
  return { update: (next: Partial<GridProps>) => rerender(gridElement(next)) };
}

function renderEditableRow(row?: BasketballRow, send?: SendStats) {
  const store = storeOf({ BASKETBALL: row ? [row] : [] });
  const statEntry = statEntryOf(store, [maya], send);
  const activeCell = createActiveCellStore({ rowKey: "1", targetId: "player" });
  const targets = gridLayout(basketballStatsDefinition).targets.map((target) => ({
    ...target,
    name: target.id,
  }));
  renderWithMessages(
    <StatsProviders store={store} statEntry={statEntry}>
      <table role="grid">
        <tbody>
          <StatsGridRow
            category="BASKETBALL"
            player={maya}
            isYou={false}
            canEdit
            targets={targets}
            best=""
            activeCell={activeCell}
            tooltip={Tooltip.createHandle()}
            problemId="sentence"
          />
        </tbody>
      </table>
    </StatsProviders>,
  );
  return {
    enter: (field: string, value: number | null) =>
      act(() => statEntry.enter("BASKETBALL", maya.id, field, value)),
    activate: (targetId: string) => act(() => activeCell.set({ rowKey: maya.id, targetId })),
  };
}

function grid() {
  return screen.getByRole("grid", { name: "Home" });
}

function cell(name: string) {
  return screen.getByRole("gridcell", { name });
}

function header(name: string) {
  return screen.getByRole("columnheader", { name });
}

function sortButton(stat: string) {
  return screen.getByRole("button", { name: `Sort by ${stat}` });
}

function order(): string[] {
  return screen
    .getAllByRole("rowheader")
    .map((row) => row.querySelector("[translate=no]")?.textContent ?? "");
}

function tabStops(): Element[] {
  return [...grid().querySelectorAll('[tabindex="0"]')];
}

function press(key: string, modifiers: { ctrlKey?: boolean; repeat?: boolean } = {}) {
  return fireEvent.keyDown(document.activeElement!, { key, ...modifiers });
}

function click(element: HTMLElement) {
  if (fireEvent.mouseDown(element)) act(() => element.focus());
  fireEvent.mouseUp(element);
  fireEvent.click(element);
}

function field() {
  return screen.getByRole<HTMLInputElement>("textbox");
}

function type(text: string) {
  fireEvent.change(field(), { target: { value: text } });
}

function renderEntry<K extends StatCategoryKey>(
  category: K,
  stats: StatsRows<K>,
  { send, players: firstPlayers = [maya, noor, omar] }: { send?: SendStats; players?: UserRef[] } = {},
) {
  const store = storeOf({ [category]: stats });
  const statEntry = statEntryOf(store, firstPlayers, send);
  const enter = vi.spyOn(statEntry, "enter");
  const element = (viewer: StatsViewer, players: readonly UserRef[]) => (
    <StatsProviders store={store} statEntry={statEntry}>
      <p id="team">Home</p>
      <SortableGrid
        category={category}
        labelledBy="team"
        players={players}
        onlyGuests={false}
        viewer={viewer}
      />
    </StatsProviders>
  );
  const { rerender } = renderWithMessages(element(STAFF, firstPlayers));
  return {
    enter,
    statEntry,
    event: (rows: StatsRows<K>) => act(() => store.swap({ [category]: rows })),
    update: ({ viewer = STAFF, players = firstPlayers }) => rerender(element(viewer, players)),
  };
}

function focus(element: HTMLElement) {
  fireEvent.focusIn(element);
  element.focus();
}

const scrollIntoView = vi.fn();

beforeEach(() => {
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});

describe("what a screen reader hears", () => {
  it("is a grid named after its team, with row and column headers", () => {
    renderGrid();

    expect(within(grid()).getAllByRole("row")).toHaveLength(4);
    for (const column of screen.getAllByRole("columnheader")) {
      expect(column).toHaveAttribute("scope", "col");
    }
    for (const row of screen.getAllByRole("rowheader")) expect(row).toHaveAttribute("scope", "row");
    expect(order()).toEqual(["Noor Aziz", "Omar Diaz", "Maya Lee"]);
    expect(screen.getByRole("rowheader", { name: "Maya Lee" })).toBeInTheDocument();
  });

  it("is the player, the full name of the stat and the value of each cell", () => {
    renderGrid();

    expect(cell("Maya Lee, Rebounds, 4")).toHaveTextContent(/^4$/);
    expect(cell("Noor Aziz, Steals, no value")).toHaveTextContent(/^$/);
    for (const each of screen.getAllByRole("gridcell")) {
      expect(each).toHaveAttribute("aria-readonly", "true");
    }
  });

  it("is each half of a pair on its own, under one header, while the pair reads as one", () => {
    renderGrid();

    const made = cell("Maya Lee, Free throws made, 3");
    const attempted = cell("Maya Lee, Free throws attempted, 5");
    expect(made.nextElementSibling).toBe(attempted);
    expect(made.textContent + attempted.textContent).toBe("3/5");
    expect(header("Free throws")).toHaveAttribute("colspan", "2");
    expect(cell("Noor Aziz, Free throws made, no value")).toHaveTextContent(/^$/);
  });

  it("is yes for a tick", () => {
    const pitching = { ...mockBaseballPitchingStatsRow({ win: true, loss: false }), user: maya };
    renderWithMessages(
      <SortableStatsGrid
        definition={baseballPitchingStatsDefinition}
        labelledBy="team"
        players={[maya]}
        onlyGuests={false}
        stats={[pitching]}
        viewer={WATCHER}
      />,
    );

    expect(cell("Maya Lee, Win, Yes")).toHaveTextContent(/^✓$/);
    expect(cell("Maya Lee, Loss, no value")).toHaveTextContent(/^$/);
  });

  it("is the full name of a column whose short label shows", () => {
    renderGrid();

    expect(header("Turnovers")).toHaveTextContent(/^TO$/);
    expect(header("Points")).toHaveTextContent(/^PTS$/);
    expect(sortButton("Points").querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("moving through the grid", () => {
  it("does not take focus when it appears", () => {
    renderGrid();

    expect(document.body).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("has one tab stop, first on the first player and then where the focus is", () => {
    renderGrid();
    expect(tabStops()).toEqual([screen.getByRole("rowheader", { name: "Noor Aziz" })]);

    focus(screen.getByRole("rowheader", { name: "Noor Aziz" }));
    press("ArrowDown");
    press("ArrowRight");

    expect(cell("Omar Diaz, Points, 20")).toHaveFocus();
    expect(tabStops()).toEqual([document.activeElement]);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", inline: "nearest" });
  });

  it("makes a clicked cell the active one", () => {
    renderGrid();

    focus(cell("Maya Lee, Rebounds, 4"));

    expect(tabStops()).toEqual([cell("Maya Lee, Rebounds, 4")]);
    press("ArrowLeft");
    expect(cell("Maya Lee, Assists, no value")).toHaveFocus();
  });

  it("walks through both halves of a pair and up to its header", () => {
    renderGrid();
    focus(cell("Maya Lee, Free throws made, 3"));

    press("ArrowRight");
    expect(cell("Maya Lee, Free throws attempted, 5")).toHaveFocus();
    press("ArrowUp");
    press("ArrowUp");
    press("ArrowUp");
    expect(header("Free throws")).toHaveFocus();
    expect(tabStops()).toEqual([header("Free throws")]);
  });

  it("leaves Tab to the browser", () => {
    renderGrid();
    focus(cell("Maya Lee, Rebounds, 4"));

    expect(fireEvent.keyDown(document.activeElement!, { key: "Tab" })).toBe(true);
    expect(fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true })).toBe(true);
  });

  it("keeps a tab stop when the active player leaves", () => {
    const { update } = renderGrid();
    focus(cell("Noor Aziz, Points, 30"));

    update({ players: [maya, omar] });

    expect(tabStops()).toHaveLength(1);
  });

  it("has a scroll container that is no tab stop of its own", () => {
    renderGrid();

    expect(grid().parentElement).toHaveAttribute("tabindex", "-1");
  });

  it("starts from the focused cell even when the grid did not see it get the focus", () => {
    renderGrid();
    const unseen = cell("Maya Lee, Rebounds, 4");
    const stop = (event: Event) => event.stopImmediatePropagation();
    window.addEventListener("focusin", stop, { capture: true });
    unseen.focus();
    window.removeEventListener("focusin", stop, { capture: true });
    expect(tabStops()).toEqual([screen.getByRole("rowheader", { name: "Noor Aziz" })]);

    press("ArrowUp");

    expect(cell("Omar Diaz, Rebounds, no value")).toHaveFocus();
  });

  it("does not let Space scroll from a player's cell or a plain header", () => {
    renderGrid();

    for (const each of [cell("Maya Lee, Rebounds, 4"), header("Turnovers")]) {
      focus(each);
      expect(fireEvent.keyDown(each, { key: " " })).toBe(false);
      expect(fireEvent.keyDown(each, { key: " ", ctrlKey: true })).toBe(true);
      expect(fireEvent.keyDown(each, { key: "Enter" })).toBe(true);
    }
  });

  it("does not scroll when new rows arrive while a cell has the focus", () => {
    const { update } = renderGrid();
    focus(cell("Noor Aziz, Rebounds, 2"));
    scrollIntoView.mockClear();

    update({ players: [{ ...maya }, { ...noor }, { ...omar }], stats: [...STATS] });
    update({ stats: [statsOf(maya, { points: 50 }), ...STATS.slice(1)] });

    expect(order()).toEqual(["Maya Lee", "Noor Aziz", "Omar Diaz"]);
    expect(cell("Noor Aziz, Rebounds, 2")).toHaveFocus();
    expect(scrollIntoView).not.toHaveBeenCalled();

    fireEvent.click(sortButton("Points"));
    expect(scrollIntoView.mock.contexts).toEqual([document.activeElement]);
  });
});

describe("the tooltip of a name", () => {
  const long = player("4", "Bartholomew Featherstonehaugh-Cholmondeley");

  beforeEach(() => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(100);
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(function (this: Element) {
      return this.textContent.length * 8;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("closes when the focus moves on to a name that fits", async () => {
    renderGrid({ viewer: STAFF, players: [long, maya], stats: [] });

    focus(screen.getByRole("rowheader", { name: long.displayName }));
    expect(await screen.findAllByText(long.displayName)).toHaveLength(2);
    press("ArrowDown");

    expect(screen.getByRole("rowheader", { name: "Maya Lee" })).toHaveFocus();
    await waitFor(() => expect(screen.getAllByText(long.displayName)).toHaveLength(1));
    expect(screen.getAllByText("Maya Lee")).toHaveLength(1);
  });
});

describe("entering", () => {
  it("a second press opens the cell, the first chooses it", () => {
    renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    const assists = cell("Maya Lee, Assists, 7");

    click(assists);
    expect(assists).toHaveFocus();
    expect(screen.queryByRole("textbox")).toBeNull();

    click(assists);
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("7");
  });

  it("a press on a worked-out stat only chooses it, however often", () => {
    renderEntry("BASKETBALL", [statsOf(maya, { points: 10 })]);
    const points = cell("Maya Lee, Points, 10");

    click(points);
    click(points);

    expect(points).toHaveFocus();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("types over a number, once per key, and Enter enters it and goes down", () => {
    const { enter } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));

    expect(press("4")).toBe(false);
    expect(field()).toHaveValue("4");
    press("Enter");

    expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "assists", 4]]);
    expect(cell("Noor Aziz, Assists, no value")).toHaveFocus();
  });

  it("goes from made to attempted with a slash, and types over what is there", () => {
    const { enter } = renderEntry("BASKETBALL", [
      statsOf(maya, { freeThrowsMade: 3, freeThrowsAttempted: 5 }),
    ]);
    focus(cell("Maya Lee, Free throws made, 3"));

    press("4");
    press("/");

    expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "freeThrowsMade", 4]]);
    expect(field()).toHaveValue("5");
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 1]);
  });

  it("a sort leaves the field open, with what is typed", () => {
    const { enter } = renderEntry("BASKETBALL", STATS);
    focus(cell("Maya Lee, Assists, no value"));
    press("4");

    expect(fireEvent.mouseDown(sortButton("Points"))).toBe(false);
    fireEvent.click(sortButton("Points"));

    expect(order()).toEqual(["Maya Lee", "Omar Diaz", "Noor Aziz"]);
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("4");
    expect(enter).not.toHaveBeenCalled();
  });

  it("Escape gives the number back", () => {
    const { enter } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));
    press("4");
    expect(field()).toHaveValue("4");

    press("Escape");

    expect(enter).not.toHaveBeenCalled();
    expect(cell("Maya Lee, Assists, 7")).toHaveFocus();
  });

  it("Escape lets go of Tab until the focus comes to a cell again", () => {
    renderEntry("BASKETBALL", []);
    focus(cell("Maya Lee, Assists, no value"));

    press("Escape");
    expect(press("Tab")).toBe(true);

    focus(cell("Noor Aziz, Assists, no value"));
    expect(press("Tab")).toBe(false);
  });

  it("Delete empties a cell, and does nothing in an empty one", () => {
    const { enter } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));

    press("Delete");
    press("Delete");

    expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "assists", null]]);
  });

  it("switches a yes/no cell with one press, and empties it with the next", () => {
    const { enter } = renderEntry("BASEBALL_PITCHING", []);

    click(cell("Maya Lee, Win, no value"));
    expect(cell("Maya Lee, Win, Yes, Saving…")).toHaveFocus();
    press(" ");
    press(" ", { repeat: true });

    expect(enter.mock.calls.map(([, , , value]) => value)).toEqual([true, null]);
  });

  it("goes on typing where a finger presses while typing", () => {
    vi.stubGlobal("matchMedia", (media: string) => ({ matches: media === "(pointer: coarse)" }));
    const { enter } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7, points: 10 })]);
    const assists = cell("Maya Lee, Assists, 7");
    click(assists);
    click(assists);
    type("8");

    const steals = cell("Noor Aziz, Steals, no value");
    expect(fireEvent.mouseDown(steals)).toBe(false);
    fireEvent.click(steals);

    expect(field()).toHaveFocus();
    expect(steals).toContainElement(field());
    expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "assists", 8]]);
    expect(fireEvent.mouseDown(cell("Maya Lee, Points, 10"))).toBe(true);
    vi.unstubAllGlobals();
  });

  it("keeps the focus on the cell when the right to edit it ends while typing", () => {
    const { enter, update } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));
    press("4");
    expect(field()).toHaveValue("4");

    update({ viewer: WATCHER });
    expect(cell("Maya Lee, Assists, 7")).toHaveFocus();

    update({ viewer: STAFF });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(enter).not.toHaveBeenCalled();
  });

  it("moves it to the first cell when the player is gone", () => {
    const { update } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));
    press("4");
    expect(field()).toHaveValue("4");

    update({ players: [noor, omar] });
    expect(screen.getByRole("rowheader", { name: "Noor Aziz" })).toHaveFocus();

    update({ players: [noor, omar, maya] });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("rowheader", { name: "Noor Aziz" })).toHaveFocus();
  });

  it("moves it to the first cell when the player of a chosen cell is gone", () => {
    const { update } = renderEntry("BASKETBALL", []);
    focus(cell("Maya Lee, Assists, no value"));

    update({ players: [noor, omar] });

    expect(screen.getByRole("rowheader", { name: "Noor Aziz" })).toHaveFocus();
  });

  it("moves it to the chosen cell when the right ends while the focus is on +1", () => {
    const { update } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));
    focus(screen.getByRole("button", { name: "Add 1 to Assists for Maya Lee" }));

    update({ viewer: { ...STAFF, enterStats: false } });

    expect(screen.queryByRole("button", { name: /^Add 1/ })).toBeNull();
    expect(cell("Maya Lee, Assists, 7")).toHaveFocus();
  });

  it("takes no focus when a player leaves after the person has left the grid", () => {
    const { update } = renderEntry("BASKETBALL", []);
    const assists = cell("Maya Lee, Assists, no value");
    act(() => assists.focus());
    act(() => assists.blur());

    update({ players: [noor, omar] });

    expect(document.body).toHaveFocus();
  });

  it("Retry gives the focus back to the cell the person was in", async () => {
    const { statEntry } = renderEntry("BASKETBALL", [], {
      send: async () => ({ kind: "noAnswer" }),
    });
    await act(async () => statEntry.enter("BASKETBALL", maya.id, "assists", 7));
    const assists = cell("Maya Lee, Assists, 7, Not saved");
    focus(assists);
    const retry = screen.getByRole("button", { name: "Try again" });
    act(() => retry.focus());

    await act(async () => fireEvent.click(retry));

    expect(assists).toHaveFocus();
  });

  it("counts with + and −, once for every repeat of a held key", () => {
    const { enter } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));

    expect(press("+")).toBe(false);
    press("+", { repeat: true });
    press("-");

    expect(cell("Maya Lee, Assists, 8, Saving…")).toHaveFocus();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(enter).not.toHaveBeenCalled();
  });

  it("a press on +1 leaves the focus on the chosen cell, and ends the typing first", () => {
    const { enter } = renderEntry("BASKETBALL", [statsOf(maya, { assists: 7 })]);
    focus(cell("Maya Lee, Assists, 7"));
    press("4");

    click(screen.getByRole("button", { name: "Add 1 to Assists for Maya Lee" }));

    expect(enter.mock.calls).toEqual([["BASKETBALL", maya.id, "assists", 4]]);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(cell("Maya Lee, Assists, 5, Saving…")).toHaveFocus();

    click(screen.getByRole("button", { name: "Take 1 from Assists for Maya Lee" }));
    expect(cell("Maya Lee, Assists, 4, Saving…")).toHaveFocus();
  });

  it("ties the cell the person is in to the sentence in the bar", () => {
    const { statEntry } = renderEntry("BASKETBALL", []);
    act(() => statEntry.enter("BASKETBALL", maya.id, "assists", 1000));
    const assists = cell("Maya Lee, Assists, 1000, Not saved");

    focus(assists);

    expect(assists).toHaveAccessibleDescription(
      "Maya Lee, Assists: Enter a number from 0 to 999.",
    );
  });
});

describe("the order of the rows for someone who may enter", () => {
  it("stays while numbers change, until they sort", () => {
    const { event } = renderEntry("BASKETBALL", STATS);
    expect(order()).toEqual(["Noor Aziz", "Omar Diaz", "Maya Lee"]);

    event([{ ...statsOf(maya, { points: 50 }), version: 1 }, ...STATS.slice(1)]);
    expect(order()).toEqual(["Noor Aziz", "Omar Diaz", "Maya Lee"]);

    fireEvent.click(sortButton("Points"));
    expect(order()).toEqual(["Omar Diaz", "Noor Aziz", "Maya Lee"]);
  });

  it("stays when a player leaves, and has a new player at the end", () => {
    const nina = player("4", "Nina Novak");
    const { update } = renderEntry("BASKETBALL", [...STATS, statsOf(nina, { points: 99 })]);

    update({ players: [nina, maya, noor] });

    expect(order()).toEqual(["Noor Aziz", "Maya Lee", "Nina Novak"]);
  });

  it("is that of the grid, with their own row first, when they get the right to enter", () => {
    const { update } = renderGrid({ stats: STATS.slice(1) });
    expect(order()).toEqual(["Noor Aziz", "Omar Diaz"]);

    update({
      stats: STATS.slice(1),
      viewer: { userId: "1", enterStats: false, enterOwnStats: true },
    });

    expect(order()).toEqual(["Maya Lee", "Noor Aziz", "Omar Diaz"]);
  });

  it("is not remembered while they may not enter", () => {
    const { event, update } = renderEntry("BASKETBALL", STATS);
    expect(order()).toEqual(["Noor Aziz", "Omar Diaz", "Maya Lee"]);

    update({ viewer: WATCHER });
    event([{ ...statsOf(maya, { points: 50 }), version: 1 }, ...STATS.slice(1)]);
    update({ viewer: STAFF });

    expect(order()).toEqual(["Maya Lee", "Noor Aziz", "Omar Diaz"]);
  });
});

describe("sorting", () => {
  it("starts with the highest value of the default stat first", () => {
    renderGrid();

    expect(order()).toEqual(["Noor Aziz", "Omar Diaz", "Maya Lee"]);
    expect(header("Points")).toHaveAttribute("aria-sort", "descending");
    expect(header("Points").querySelector("svg.lucide-arrow-down")).not.toBeNull();
    expect(header("Assists")).not.toHaveAttribute("aria-sort");
    expect(header("Assists").querySelector("svg.lucide-arrow-up-down")).not.toBeNull();
  });

  it("turns around on a click, and moves to another column", () => {
    renderGrid();

    fireEvent.click(sortButton("Points"));
    expect(order()).toEqual(["Maya Lee", "Omar Diaz", "Noor Aziz"]);
    expect(header("Points")).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(sortButton("Rebounds"));
    expect(order()).toEqual(["Noor Aziz", "Maya Lee", "Omar Diaz"]);
    expect(header("Rebounds")).toHaveAttribute("aria-sort", "ascending");
    expect(header("Points")).not.toHaveAttribute("aria-sort");
  });

  it.each(["Enter", " "])("works with %j from the header, which keeps the focus", (key) => {
    renderGrid();
    focus(cell("Noor Aziz, Points, 30"));
    press("ArrowUp");
    expect(sortButton("Points")).toHaveFocus();

    press(key);
    expect(order()).toEqual(["Maya Lee", "Omar Diaz", "Noor Aziz"]);
    expect(sortButton("Points")).toHaveFocus();

    press(key, { repeat: true });
    expect(order()).toEqual(["Maya Lee", "Omar Diaz", "Noor Aziz"]);
  });

  it("keeps the focus on the same player and stat when the header is clicked", () => {
    renderGrid();
    focus(cell("Noor Aziz, Rebounds, 2"));

    expect(fireEvent.mouseDown(sortButton("Points"))).toBe(false);
    fireEvent.click(sortButton("Points"));

    expect(order()).toEqual(["Maya Lee", "Omar Diaz", "Noor Aziz"]);
    expect(cell("Noor Aziz, Rebounds, 2")).toHaveFocus();
    expect(tabStops()).toEqual([document.activeElement]);
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(document.activeElement);
  });

  it("is offered only on the headline stats", () => {
    renderGrid();

    expect(
      screen.getAllByRole("button").map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Points", "Assists", "Rebounds", "Steals", "Blocks"].map((name) => `Sort by ${name}`));
  });
});

describe("rows", () => {
  it("start with the viewer's own, labelled, when they enter only their own stats", () => {
    renderGrid({
      viewer: { userId: "1", enterStats: false, enterOwnStats: true },
      stats: STATS.slice(1),
    });

    expect(order()).toEqual(["Maya Lee", "Noor Aziz", "Omar Diaz"]);
    expect(screen.getByRole("rowheader", { name: "Maya Lee You" })).toBeInTheDocument();
    expect(screen.getAllByText("You")).toHaveLength(1);
  });

  it("do not label someone who may enter for anyone", () => {
    renderGrid({ viewer: { userId: "1", enterStats: true, enterOwnStats: true } });

    expect(screen.queryByText("You")).toBeNull();
  });

  it("are empty for a player without stats", () => {
    renderGrid({ viewer: STAFF, stats: [] });

    expect(order()).toEqual(["Maya Lee", "Noor Aziz", "Omar Diaz"]);
    for (const each of screen.getAllByRole("gridcell")) expect(each).toHaveTextContent(/^$/);
  });

  it("keep the name as written and the picture silent", () => {
    renderGrid();

    const row = screen.getByRole("rowheader", { name: "Maya Lee" });
    expect(within(row).getByText("Maya Lee")).toHaveAttribute("translate", "no");
  });
});

describe("a grid without rows", () => {
  it.each([
    ["to someone watching", WATCHER, false, "No stats yet"],
    ["to someone watching a team of guests", WATCHER, true, "No stats yet"],
    [
      "to someone who may enter stats for a team of guests",
      STAFF,
      true,
      "Stats can be kept only for players with an account. Guests need an account first.",
    ],
  ])("says why %s", (_who, viewer, onlyGuests, text) => {
    renderGrid({ viewer, onlyGuests, players: [], stats: [] });

    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("grid")).toBeNull();
  });
});

describe("how cells look", () => {
  it("makes the best of a column bold as well as coloured, ties included", () => {
    renderGrid({ stats: [...STATS.slice(0, 2), statsOf(omar, { points: 30, turnovers: 6 })] });

    expect(cell("Noor Aziz, Points, 30")).toHaveClass("font-semibold", "text-primary");
    expect(cell("Omar Diaz, Points, 30")).toHaveClass("font-semibold", "text-primary");
    expect(cell("Maya Lee, Points, 10")).not.toHaveClass("font-semibold");
    expect(cell("Omar Diaz, Turnovers, 6")).not.toHaveClass("font-semibold");
  });

  it("marks no best when every player with a value has the same one", () => {
    renderGrid({
      stats: [
        statsOf(maya, { points: 0, assists: 5 }),
        statsOf(noor, { points: 0, assists: 5 }),
        statsOf(omar, { points: 0 }),
      ],
    });

    for (const name of ["Maya Lee, Points, 0", "Omar Diaz, Points, 0", "Noor Aziz, Assists, 5"]) {
      expect(cell(name)).not.toHaveClass("font-semibold");
    }
  });

  it("marks no best when only one player has stats", () => {
    renderGrid({ viewer: STAFF, stats: [STATS[0]] });

    expect(cell("Maya Lee, Points, 10")).not.toHaveClass("font-semibold");
  });

  it("does not look writable to someone who may enter nothing", () => {
    renderGrid();

    expect(grid()).not.toHaveAttribute("data-editable");
    for (const each of screen.getAllByRole("gridcell")) {
      expect(each).toHaveClass("cursor-default");
      expect(each).not.toHaveClass("cursor-cell");
      expect(each).not.toHaveClass("min-w-11");
      expect(each).toHaveAttribute("aria-readonly", "true");
    }
  });

  it("looks writable to someone who may enter, except in worked-out stats", () => {
    renderGrid({ viewer: STAFF });

    expect(grid()).toHaveAttribute("data-editable");
    expect(cell("Maya Lee, Assists, no value")).toHaveClass(
      "cursor-cell",
      "min-w-11",
      "font-medium",
    );
    expect(cell("Maya Lee, Assists, no value")).toHaveAttribute("aria-readonly", "false");
    expect(cell("Maya Lee, Points, 10")).toHaveClass("cursor-default");
    expect(cell("Maya Lee, Points, 10")).toHaveAttribute("aria-readonly", "true");
  });

  it("has a bar for entering, and tells how to use the grid, only to someone who may enter", () => {
    const { update } = renderGrid();
    expect(screen.queryByRole("status")).toBeNull();
    expect(grid()).not.toHaveAccessibleDescription();

    update({ viewer: STAFF });

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(grid()).toHaveAccessibleDescription(
      "Type to enter a number, or press + or − to change it by 1. Press Enter or Tab to go on. To leave the grid, press Escape, then Tab; while typing, press Escape twice.",
    );
  });
});

describe("a row that is entered in", () => {
  it("shows an entered number over the server's, and worked-out stats from the server only", () => {
    const row = mockTennisStatsRow({ firstServesIn: 1, firstServeAttempts: 4 });
    const store = storeOf({ TENNIS: [{ ...row, user: maya }] });
    const statEntry = statEntryOf(store, [maya]);
    renderWithMessages(
      <StatsProviders store={store} statEntry={statEntry}>
        <StatsGrid
          category="TENNIS"
          labelledBy="team"
          players={[maya]}
          onlyGuests={false}
          viewer={STAFF}
          sort={null}
          onSort={vi.fn()}
        />
      </StatsProviders>,
    );

    act(() => statEntry.enter("TENNIS", maya.id, "firstServesIn", 2));

    expect(cell("Maya Lee, First serves in, 2, Saving…")).toHaveTextContent(/^2\/$/);
    expect(cell("Maya Lee, First serve percentage, 25%")).toBeInTheDocument();
  });

  it("shows an empty half of a pair as empty, with its slash", () => {
    const { enter } = renderEditableRow();

    enter("freeThrowsAttempted", 5);

    const made = cell("Maya Lee, freeThrowsMade, no value");
    expect(made).toHaveTextContent(/^\/$/);
    expect(made.nextElementSibling).toHaveTextContent(/^5$/);
  });

  it.each<[string, SendStats | undefined, number, string, string]>([
    ["saving", undefined, 7, "Saving…", "saving"],
    ["not saved", async () => ({ kind: "noAnswer" }), 7, "Not saved", "notSaved"],
    ["breaking a rule", undefined, 1000, "Not saved", "notSaved"],
  ])("says and marks the state of a cell: %s", async (_state, send, value, spoken, mark) => {
    const { enter } = renderEditableRow(statsOf(maya), send);

    await act(async () => enter("assists", value));

    const entered = cell(`Maya Lee, assists, ${value}, ${spoken}`);
    expect(entered.querySelector("[data-state]")).toHaveAttribute("data-state", mark);
    expect(entered.hasAttribute("aria-invalid")).toBe(value === 1000);
    expect(cell("Maya Lee, steals, no value").querySelector("[data-state]")).toBeNull();
  });

  it("ties the active cell to the sentence of the rule it breaks", () => {
    const { enter, activate } = renderEditableRow();
    enter("assists", 1000);
    const entered = cell("Maya Lee, assists, 1000, Not saved");
    expect(entered).not.toHaveAttribute("aria-describedby");

    activate("assists");
    expect(entered).toHaveAttribute("aria-describedby", "sentence");

    enter("assists", 9);
    expect(entered).not.toHaveAttribute("aria-describedby");
  });
});
