import { useTabIndex } from "@/components/game/stats-grid/active-cell";
import { footballOffensiveStatsDefinition } from "@/lib/stats/football";
import type { UserRef } from "@/lib/types/game";
import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../helpers/render-with-messages";
import { SortableStatsGrid } from "../../../helpers/sortable-stats-grid";

vi.mock("@/components/game/stats-grid/active-cell", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/components/game/stats-grid/active-cell")>();
  return { ...original, useTabIndex: vi.fn(original.useTabIndex) };
});

const PLAYERS = Array.from(
  { length: 60 },
  (_, i): UserRef => ({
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
