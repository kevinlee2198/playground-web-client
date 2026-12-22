import { StatsTable } from "@/components/game/stats-table";
import { basketballStatsDefinition } from "@/lib/stats/basketball";
import type { UserRef } from "@/lib/types/game";
import type { UserStatsRow } from "@/lib/types/stats/base";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import { fireEvent, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

type BasketballRow = UserStatsRow<BasketballStatsRowFragment>;

function makeUser(id: string): UserRef {
  return {
    __typename: "User",
    id,
    displayName: `User ${id}`,
    username: `user${id}`,
    profilePicture: null,
  };
}

function makeStats(
  userId: string,
  overrides: Partial<BasketballRow> = {},
): BasketballRow {
  return {
    id: `stats-${userId}`,
    version: 0,
    user: makeUser(userId),
    points: 10,
    assists: 1,
    totalRebounds: 1,
    offensiveRebounds: 0,
    defensiveRebounds: 1,
    steals: 0,
    blocks: 0,
    turnovers: 0,
    personalFouls: 0,
    fieldGoalsMade: 1,
    fieldGoalsAttempted: 2,
    fieldGoalPercentage: 50,
    threePointersMade: 0,
    threePointersAttempted: 0,
    threePointerPercentage: null,
    twoPointersMade: 1,
    twoPointersAttempted: 2,
    twoPointerPercentage: 50,
    freeThrowsMade: 0,
    freeThrowsAttempted: 0,
    freeThrowPercentage: null,
    ...overrides,
  };
}

type TableProps = ComponentProps<typeof StatsTable<BasketballStatsRowFragment>>;

function renderTable(props: Partial<TableProps> = {}) {
  return renderWithMessages(
    <StatsTable
      definition={basketballStatsDefinition}
      teamName="Team"
      rows={[makeStats("7"), makeStats("8")]}
      {...props}
    />,
  );
}

function rowOrder(): string[] {
  return screen
    .getAllByRole("rowheader")
    .map((cell) => within(cell).getByText(/^User \d+$/).textContent ?? "");
}

function columnHeader(label: string): HTMLElement {
  const header = screen
    .getAllByRole("columnheader")
    .find((cell) => cell.textContent === label);
  if (!header) throw new Error(`No column header ${label}`);
  return header;
}

describe("StatsTable empty state", () => {
  it("shows the empty message and no table when there are no rows", () => {
    renderTable({ rows: [] });

    expect(screen.getByText("No stats yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("StatsTable sorting", () => {
  const unsorted = [
    makeStats("1", { points: 10, assists: 4 }),
    makeStats("2", { points: 30, assists: 2 }),
    makeStats("3", { points: 20, assists: 9 }),
  ];

  it("starts sorted by the definition's default stat, descending", () => {
    renderTable({ rows: unsorted });

    expect(rowOrder()).toEqual(["User 2", "User 3", "User 1"]);
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "descending");
  });

  it("toggles between ascending and descending on the sorted column", () => {
    renderTable({ rows: unsorted });

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(rowOrder()).toEqual(["User 1", "User 3", "User 2"]);
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(rowOrder()).toEqual(["User 2", "User 3", "User 1"]);
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "descending");
  });

  it("sorts a newly clicked column ascending even when the previous column was ascending", () => {
    renderTable({ rows: unsorted });

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(screen.getByRole("button", { name: "AST" }));

    expect(rowOrder()).toEqual(["User 2", "User 1", "User 3"]);
    expect(columnHeader("AST")).toHaveAttribute("aria-sort", "ascending");
    expect(columnHeader("PTS")).not.toHaveAttribute("aria-sort");
  });

  it("sorts a newly clicked column ascending and moves aria-sort to it", () => {
    renderTable({ rows: unsorted });

    fireEvent.click(screen.getByRole("button", { name: "AST" }));

    expect(rowOrder()).toEqual(["User 2", "User 1", "User 3"]);
    expect(columnHeader("AST")).toHaveAttribute("aria-sort", "ascending");
    expect(columnHeader("PTS")).not.toHaveAttribute("aria-sort");
  });

  it("puts rows without a value last in both directions", () => {
    renderTable({
      rows: [
        makeStats("1", { points: 5 }),
        makeStats("2", { points: null }),
        makeStats("3", { points: 9 }),
        makeStats("4", { points: 0 }),
        makeStats("5", { points: null }),
      ],
    });

    expect(rowOrder()).toEqual(["User 3", "User 1", "User 4", "User 2", "User 5"]);

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(rowOrder()).toEqual(["User 4", "User 1", "User 3", "User 2", "User 5"]);
  });

  it("keeps the incoming order of rows with equal values in both directions", () => {
    renderTable({
      rows: [
        makeStats("1", { points: 7 }),
        makeStats("2", { points: 3 }),
        makeStats("3", { points: 7 }),
        makeStats("4", { points: 3 }),
      ],
    });

    expect(rowOrder()).toEqual(["User 1", "User 3", "User 2", "User 4"]);

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(rowOrder()).toEqual(["User 2", "User 4", "User 1", "User 3"]);
  });

  it("names each sort button by its column label and leaves the state to aria-sort", () => {
    renderTable({ rows: unsorted });

    const points = screen.getByRole("button", { name: "PTS" });
    expect(points).not.toHaveAttribute("aria-label");
    expect(points.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "descending");
    expect(columnHeader("AST")).not.toHaveAttribute("aria-sort");
  });

  it("shows the sort direction in the header icon", () => {
    renderTable({ rows: unsorted });

    expect(columnHeader("PTS").querySelector("svg.lucide-arrow-down")).not.toBeNull();
    expect(columnHeader("AST").querySelector("svg.lucide-arrow-up-down")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(columnHeader("PTS").querySelector("svg.lucide-arrow-up")).not.toBeNull();
  });

  it("offers no sort button on plain stat columns", () => {
    renderTable({ rows: unsorted });

    expect(within(columnHeader("TO")).queryByRole("button")).toBeNull();
    expect(within(columnHeader("User")).queryByRole("button")).toBeNull();
  });
});

describe("StatsTable semantics", () => {
  it("marks column headers and makes each person's cell the row header", () => {
    renderTable();

    for (const header of screen.getAllByRole("columnheader")) {
      expect(header).toHaveAttribute("scope", "col");
    }
    const rowHeaders = screen.getAllByRole("rowheader");
    expect(rowHeaders).toHaveLength(2);
    expect(rowHeaders[0]).toHaveAttribute("scope", "row");
    expect(rowHeaders[0]).toHaveTextContent("User 7");
  });
});

describe("StatsTable highlight", () => {
  function pointsCell(user: string): HTMLElement {
    const row = screen.getByRole("rowheader", { name: new RegExp(`${user}$`) }).closest("tr");
    if (!row) throw new Error(`No row for ${user}`);
    return within(row).getByText(/^\d+$|^-$/, { selector: "td:nth-child(2) span" });
  }

  it("highlights the column's best value when there are two or more rows", () => {
    renderTable({ rows: [makeStats("1", { points: 12 }), makeStats("2", { points: 8 })] });

    expect(pointsCell("User 1")).toHaveClass("font-semibold", "text-primary");
    expect(pointsCell("User 2")).not.toHaveClass("font-semibold");
  });

  it("highlights every row that ties for the best value", () => {
    renderTable({
      rows: [makeStats("1", { points: 12 }), makeStats("2", { points: 12 }), makeStats("3", { points: 4 })],
    });

    expect(pointsCell("User 1")).toHaveClass("font-semibold");
    expect(pointsCell("User 2")).toHaveClass("font-semibold");
    expect(pointsCell("User 3")).not.toHaveClass("font-semibold");
  });

  it("highlights nothing with a single row", () => {
    renderTable({ rows: [makeStats("1", { points: 12 })] });

    expect(pointsCell("User 1")).not.toHaveClass("font-semibold");
  });

  it("never highlights a missing value", () => {
    renderTable({ rows: [makeStats("1", { points: null }), makeStats("2", { points: null })] });

    expect(pointsCell("User 1")).toHaveTextContent("-");
    expect(pointsCell("User 1")).not.toHaveClass("font-semibold");
  });

  it("never highlights a stat that is not a highlighted stat", () => {
    renderTable({ rows: [makeStats("1", { turnovers: 5 }), makeStats("2", { turnovers: 1 })] });

    const turnovers = screen.getAllByText("5");
    expect(turnovers.some((cell) => cell.classList.contains("font-semibold"))).toBe(false);
  });
});
