import { StatsTable, type StatsEditFormProps } from "@/components/game/stats-table";
import { toast } from "@/components/ui/toast";
import { basketballStatsDefinition } from "@/lib/stats/basketball";
import { GameStatus } from "@/graphql/enums.generated";
import type { FlagStatKey, NumberStatKey } from "@/lib/stats/definition";
import type { UserRef } from "@/lib/types/game";
import type { SaveStatsInput, UserStatsRow } from "@/lib/types/stats/base";
import type { BasketballStatsRowFragment } from "@/lib/stats/basketball.generated";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

type BasketballRow = UserStatsRow<BasketballStatsRowFragment>;

vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

vi.mock("@/components/ui/select", () => ({
  Select: ({
    children,
    items,
    value,
    onValueChange,
  }: {
    children: ReactNode;
    items: { value: string; label: string }[];
    value: string | null;
    onValueChange: (value: string | null) => void;
  }) => (
    <div data-testid="picker" data-value={value ?? ""}>
      {children}
      {items.map((item) => (
        <button key={item.value} type="button" onClick={() => onValueChange(item.value)}>
          {`Pick ${item.label}`}
        </button>
      ))}
    </div>
  ),
  SelectTrigger: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children: ReactNode }) => (
    <div data-testid="picker-option">{children}</div>
  ),
}));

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
): { node: BasketballRow } {
  return {
    node: {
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
    },
  };
}

const save = vi.fn<(input: SaveStatsInput) => Promise<{ success: boolean; message?: string }>>();

function EditFormStub({ initialData, onOpenChange }: StatsEditFormProps<BasketballRow>) {
  return (
    <div role="dialog" aria-label={`Editing ${initialData.user.displayName}`}>
      <button type="button" onClick={() => onOpenChange(false)}>
        Close form
      </button>
    </div>
  );
}

type TableProps = ComponentProps<
  typeof StatsTable<
    BasketballRow,
    NumberStatKey<BasketballRow>,
    FlagStatKey<BasketballRow>
  >
>;

function renderTable(props: Partial<TableProps> = {}) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <StatsTable
        category={{ definition: basketballStatsDefinition, save, EditForm: EditFormStub }}
        gameId="1"
        teamName="Team"
        stats={[makeStats("7"), makeStats("8")]}
        gameStatus={GameStatus.IN_PROGRESS}
        availableUsers={[makeUser("7"), makeUser("8"), makeUser("9"), makeUser("10")]}
        canEnterStats={false}
        canEnterOwnStats={false}
        currentUserId="7"
        {...props}
      />
    </NextIntlClientProvider>,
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

function editButtons(): HTMLElement[] {
  return screen.queryAllByRole("button", { name: /^Edit stats for / });
}

describe("StatsTable permissions", () => {
  it("shows edit controls on every row when canEnterStats on an IN_PROGRESS game", () => {
    renderTable({ canEnterStats: true });

    expect(editButtons()).toHaveLength(2);
    expect(screen.getAllByTestId("picker-option")).toHaveLength(2);
  });

  it("SELF_REPORT participant sees edit only on their own row", () => {
    renderTable({
      canEnterOwnStats: true,
      stats: [makeStats("7"), makeStats("8")],
      availableUsers: [makeUser("8"), makeUser("9")],
    });

    expect(editButtons()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Edit stats for User 7" })).toBeInTheDocument();
    expect(screen.queryByTestId("picker-option")).not.toBeInTheDocument();
  });

  it("offers only the viewer in the picker when only canEnterOwnStats", () => {
    renderTable({
      canEnterOwnStats: true,
      stats: [makeStats("8")],
      availableUsers: [makeUser("7"), makeUser("8"), makeUser("9")],
    });

    const options = screen.getAllByTestId("picker-option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("User 7");
  });

  it("hides edit controls when both flags are false", () => {
    renderTable();

    expect(editButtons()).toHaveLength(0);
    expect(screen.queryByTestId("picker-option")).not.toBeInTheDocument();
  });

  it("shows no actions column to a viewer who cannot edit", () => {
    renderTable();

    expect(screen.queryByRole("columnheader", { name: "Actions" })).toBeNull();
    expect(screen.getAllByRole("columnheader").at(-1)).toHaveTextContent("FT%");
  });

  it("hides edit controls on FINALIZED even when canEnterStats", () => {
    renderTable({ canEnterStats: true, gameStatus: GameStatus.FINALIZED });

    expect(editButtons()).toHaveLength(0);
    expect(screen.queryByTestId("picker-option")).not.toBeInTheDocument();
  });

  it("names each edit button after the person whose stats it edits", () => {
    renderTable({ canEnterStats: true });

    expect(screen.getByRole("button", { name: "Edit stats for User 7" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit stats for User 8" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("opens the sport's edit form with the row's stats and closes it again", () => {
    renderTable({ canEnterStats: true });

    fireEvent.click(screen.getByRole("button", { name: "Edit stats for User 8" }));
    expect(screen.getByRole("dialog", { name: "Editing User 8" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close form" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("StatsTable adding a stats row", () => {
  it("saves an empty row for the picked user and confirms it", async () => {
    save.mockResolvedValue({ success: true });
    renderTable({ canEnterStats: true });

    fireEvent.click(screen.getByRole("button", { name: "Pick User 9" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add Stats Row" }));
    });

    expect(save).toHaveBeenCalledWith({ userId: "9", gameId: "1" });
    expect(toast.add).toHaveBeenCalledWith({ title: "Stats row added", type: "success" });
  });

  it("shows the server's message when saving fails, else a translated fallback", async () => {
    save.mockResolvedValueOnce({ success: false, message: "Game is archived" });
    save.mockResolvedValueOnce({ success: false });
    renderTable({ canEnterStats: true });

    fireEvent.click(screen.getByRole("button", { name: "Pick User 9" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add Stats Row" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add Stats Row" }));
    });

    expect(toast.add).toHaveBeenNthCalledWith(1, { title: "Game is archived", type: "error" });
    expect(toast.add).toHaveBeenNthCalledWith(2, { title: "Failed to add stats", type: "error" });
  });

  it("keeps the add button disabled until a user is picked", () => {
    renderTable({ canEnterStats: true });

    expect(screen.getByRole("button", { name: "Add Stats Row" })).toBeDisabled();
  });

  it("disables the add button while saving and clears the picked user after a save", async () => {
    const pendingSave = Promise.withResolvers<{ success: boolean }>();
    save.mockReturnValue(pendingSave.promise);
    renderTable({ canEnterStats: true });

    fireEvent.click(screen.getByRole("button", { name: "Pick User 9" }));
    expect(screen.getByTestId("picker")).toHaveAttribute("data-value", "9");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add Stats Row" }));
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Add Stats Row" })).toBeDisabled();

    await act(async () => {
      pendingSave.resolve({ success: true });
    });
    expect(screen.getByTestId("picker")).toHaveAttribute("data-value", "");
    expect(screen.getByRole("button", { name: "Add Stats Row" })).toBeDisabled();
  });
});

describe("StatsTable empty state", () => {
  it("shows the empty message and no table when there are no rows", () => {
    renderTable({ stats: [] });

    expect(screen.getByText("No stats recorded yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("still offers the add controls when there are no rows", () => {
    renderTable({ stats: [], canEnterStats: true });

    expect(screen.getAllByTestId("picker-option")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Add Stats Row" })).toBeInTheDocument();
  });
});

describe("StatsTable sorting", () => {
  const unsorted = [
    makeStats("1", { points: 10, assists: 4 }),
    makeStats("2", { points: 30, assists: 2 }),
    makeStats("3", { points: 20, assists: 9 }),
  ];

  it("starts sorted by the definition's default stat, descending", () => {
    renderTable({ stats: unsorted });

    expect(rowOrder()).toEqual(["User 2", "User 3", "User 1"]);
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "descending");
  });

  it("toggles between ascending and descending on the sorted column", () => {
    renderTable({ stats: unsorted });

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(rowOrder()).toEqual(["User 1", "User 3", "User 2"]);
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(rowOrder()).toEqual(["User 2", "User 3", "User 1"]);
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "descending");
  });

  it("sorts a newly clicked column ascending even when the previous column was ascending", () => {
    renderTable({ stats: unsorted });

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(screen.getByRole("button", { name: "AST" }));

    expect(rowOrder()).toEqual(["User 2", "User 1", "User 3"]);
    expect(columnHeader("AST")).toHaveAttribute("aria-sort", "ascending");
    expect(columnHeader("PTS")).not.toHaveAttribute("aria-sort");
  });

  it("sorts a newly clicked column ascending and moves aria-sort to it", () => {
    renderTable({ stats: unsorted });

    fireEvent.click(screen.getByRole("button", { name: "AST" }));

    expect(rowOrder()).toEqual(["User 2", "User 1", "User 3"]);
    expect(columnHeader("AST")).toHaveAttribute("aria-sort", "ascending");
    expect(columnHeader("PTS")).not.toHaveAttribute("aria-sort");
  });

  it("puts rows without a value last in both directions", () => {
    renderTable({
      stats: [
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
      stats: [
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
    renderTable({ stats: unsorted });

    const points = screen.getByRole("button", { name: "PTS" });
    expect(points).not.toHaveAttribute("aria-label");
    expect(points.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(columnHeader("PTS")).toHaveAttribute("aria-sort", "descending");
    expect(columnHeader("AST")).not.toHaveAttribute("aria-sort");
  });

  it("shows the sort direction in the header icon", () => {
    renderTable({ stats: unsorted });

    expect(columnHeader("PTS").querySelector("svg.lucide-arrow-down")).not.toBeNull();
    expect(columnHeader("AST").querySelector("svg.lucide-arrow-up-down")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(columnHeader("PTS").querySelector("svg.lucide-arrow-up")).not.toBeNull();
  });

  it("offers no sort button on plain stat columns", () => {
    renderTable({ stats: unsorted });

    expect(within(columnHeader("TO")).queryByRole("button")).toBeNull();
    expect(within(columnHeader("User")).queryByRole("button")).toBeNull();
  });
});

describe("StatsTable semantics", () => {
  it("marks column headers and makes each person's cell the row header", () => {
    renderTable({ canEnterStats: true });

    for (const header of screen.getAllByRole("columnheader")) {
      expect(header).toHaveAttribute("scope", "col");
    }
    const rowHeaders = screen.getAllByRole("rowheader");
    expect(rowHeaders).toHaveLength(2);
    expect(rowHeaders[0]).toHaveAttribute("scope", "row");
    expect(rowHeaders[0]).toHaveTextContent("User 7");
  });

  it("gives the edit column a translated header for assistive technology", () => {
    renderTable({ canEnterStats: true });

    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
  });
});

describe("StatsTable highlight", () => {
  function pointsCell(user: string): HTMLElement {
    const row = screen.getByRole("rowheader", { name: new RegExp(`${user}$`) }).closest("tr");
    if (!row) throw new Error(`No row for ${user}`);
    return within(row).getByText(/^\d+$|^-$/, { selector: "td:nth-child(2) span" });
  }

  it("highlights the column's best value when there are two or more rows", () => {
    renderTable({ stats: [makeStats("1", { points: 12 }), makeStats("2", { points: 8 })] });

    expect(pointsCell("User 1")).toHaveClass("font-semibold", "text-primary");
    expect(pointsCell("User 2")).not.toHaveClass("font-semibold");
  });

  it("highlights every row that ties for the best value", () => {
    renderTable({
      stats: [makeStats("1", { points: 12 }), makeStats("2", { points: 12 }), makeStats("3", { points: 4 })],
    });

    expect(pointsCell("User 1")).toHaveClass("font-semibold");
    expect(pointsCell("User 2")).toHaveClass("font-semibold");
    expect(pointsCell("User 3")).not.toHaveClass("font-semibold");
  });

  it("highlights nothing with a single row", () => {
    renderTable({ stats: [makeStats("1", { points: 12 })] });

    expect(pointsCell("User 1")).not.toHaveClass("font-semibold");
  });

  it("never highlights a missing value", () => {
    renderTable({ stats: [makeStats("1", { points: null }), makeStats("2", { points: null })] });

    expect(pointsCell("User 1")).toHaveTextContent("-");
    expect(pointsCell("User 1")).not.toHaveClass("font-semibold");
  });

  it("never highlights a stat that is not a highlighted stat", () => {
    renderTable({ stats: [makeStats("1", { turnovers: 5 }), makeStats("2", { turnovers: 1 })] });

    const turnovers = screen.getAllByText("5");
    expect(turnovers.some((cell) => cell.classList.contains("font-semibold"))).toBe(false);
  });
});
