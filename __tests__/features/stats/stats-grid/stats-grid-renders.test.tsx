import { useTabIndex } from "@/features/stats/stats-grid/active-cell";
import { StatsGrid } from "@/features/stats/stats-grid/stats-grid";
import { footballOffensiveStatsDefinition } from "@/features/stats/football";
import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import { mockBasketballStatsRow } from "../../../../tests/fixtures/mock-data/game-stats";
import type { MockUserRef } from "../../../../tests/fixtures/mock-data/games";
import {
  SortableStatsGrid,
  statEntryOf,
  StatsProviders,
  storeOf,
} from "../../../helpers/sortable-stats-grid";

vi.mock("@/features/stats/stats-grid/active-cell", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/features/stats/stats-grid/active-cell")>();
  return { ...original, useTabIndex: vi.fn(original.useTabIndex) };
});

const PLAYERS = Array.from(
  { length: 60 },
  (_, i): MockUserRef => ({
    __typename: "User",
    id: String(i + 1),
    displayName: `Player ${i + 1}`,
    username: `player${i + 1}`,
    profilePicture: null,
  }),
);

function renderedCells(): string[] {
  return vi.mocked(useTabIndex).mock.calls.map(([, row, target]) => `${row} ${target}`);
}

function renderedRows(): string[] {
  const rows = vi.mocked(useTabIndex).mock.calls.map(([, row]) => row);
  return [...new Set(rows)].filter((row) => row !== "header").toSorted();
}

it("renders only the cell left and the cell reached when an arrow key moves in 60 rows", () => {
  Element.prototype.scrollIntoView = vi.fn();
  renderWithMessages(
    <SortableStatsGrid
      definition={footballOffensiveStatsDefinition}
      labelledBy="team"
      players={PLAYERS}
      onlyGuests={false}
      stats={[]}
      viewer={{ userId: null, enterStats: true, enterOwnStats: false }}
    />,
  );
  act(() => screen.getByRole("rowheader", { name: "Player 1" }).focus());
  fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
  vi.mocked(useTabIndex).mockClear();

  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });

  expect(renderedCells().toSorted()).toEqual(["1 completions", "2 completions"]);

  vi.mocked(useTabIndex).mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Sort by Passing yards" }));
  expect(renderedCells().filter((cell) => !cell.startsWith("header"))).toEqual([]);
});

describe("a row that changes live", () => {
  const rowOf = (index: number, points: number, version = 0) => ({
    ...mockBasketballStatsRow({ id: String(index + 1), version, points }),
    user: PLAYERS[index],
  });

  function renderLive() {
    const rows = PLAYERS.map((_, index) => rowOf(index, 100 - index));
    const store = storeOf({ BASKETBALL: rows });
    const statEntry = statEntryOf(store, PLAYERS);
    renderWithMessages(
      <StatsProviders store={store} statEntry={statEntry}>
        <StatsGrid
          category="BASKETBALL"
          labelledBy="team"
          players={PLAYERS}
          onlyGuests={false}
          viewer={{ userId: null, enterStats: false, enterOwnStats: false }}
          sort={{ key: "points", direction: "descending" }}
          onSort={vi.fn()}
        />
      </StatsProviders>,
    );
    vi.mocked(useTabIndex).mockClear();
    return {
      enter: (index: number, field: string, value: number) =>
        act(() => statEntry.enter("BASKETBALL", PLAYERS[index].id, field, value)),
      save: (index: number, points: number) =>
        act(() =>
          store.swap({
            BASKETBALL: rows.map((row, each) =>
              each === index ? { ...rowOf(index, points, 1), assists: 1 } : { ...row },
            ),
          }),
        ),
    };
  }

  function order(): string[] {
    return screen.getAllByRole("rowheader").map((row) => row.textContent);
  }

  it("renders that row and no other", () => {
    const { save } = renderLive();

    save(9, 91);

    expect(renderedRows()).toEqual(["10"]);
    expect(screen.getByRole("gridcell", { name: "Player 10, Assists, 1" })).toBeInTheDocument();
  });

  it("draws only the row that was entered in", () => {
    const { enter } = renderLive();

    enter(9, "assists", 7);
    enter(9, "steals", 2);

    expect(renderedRows()).toEqual(["10"]);
    expect(
      screen.getByRole("gridcell", { name: "Player 10, Steals, 2, Saving…" }),
    ).toBeInTheDocument();
  });

  it("renders only the rows whose best mark changes when it takes the lead, and moves up", () => {
    const { save } = renderLive();

    save(9, 120);

    expect(renderedRows()).toEqual(["1", "10"]);
    expect(order().slice(0, 2)).toEqual([
      expect.stringContaining("Player 10"),
      expect.stringContaining("Player 1"),
    ]);
  });
});
