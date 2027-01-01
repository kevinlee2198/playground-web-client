import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { SeasonTables } from "@/features/league/season-tables";
import { AheadBy, SportType } from "@/graphql/enums.generated";
import { mockSeasonTable, mockStandingsRow } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Tables = Partial<React.ComponentProps<typeof SeasonTables>>;

function show(props: Tables) {
  renderWithMessages(
    <SeasonTables sportType={SportType.SOCCER} tables={[]} ownTeams={[]} {...props} />,
  );
}

const showRows = (rows: ReturnType<typeof mockStandingsRow>[], props: Tables = {}) =>
  show({ tables: [mockSeasonTable(rows)], ...props });

function shownRows() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));
}

const rowOf = (team: string) => screen.getByRole("row", { name: new RegExp(team) });
const tableNames = () => screen.getAllByRole("table").map((table) => table.getAttribute("aria-label"));

it("goes by points where the sport has them, and shows a shared place twice", () => {
  const second = { rank: 2, gamesPlayed: 6, wins: 4, ties: 1, losses: 1, points: 13, winPct: 0.75 };
  showRows([
    mockStandingsRow("Reds", {
      gamesPlayed: 6,
      wins: 5,
      losses: 1,
      points: 15,
      scoreFor: 12,
      scoreAgainst: 4,
    }),
    mockStandingsRow("Blues", second),
    mockStandingsRow("Golds", second),
    mockStandingsRow("Greens", {
      rank: 4,
      gamesPlayed: 6,
      wins: 2,
      losses: 4,
      points: 6,
      scoreFor: 3,
      scoreAgainst: 11,
    }),
  ]);

  expect(shownRows()).toEqual([
    ["1", "Reds", "6", "5", "0", "1", "12", "4", "+8", "15"],
    ["2", "Blues", "6", "4", "1", "1", "0", "0", "0", "13"],
    ["2", "Golds", "6", "4", "1", "1", "0", "0", "0", "13"],
    ["4", "Greens", "6", "2", "0", "4", "3", "11", "-8", "6"],
  ]);
  expect(screen.getByRole("columnheader", { name: "Points" })).toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Win percentage" })).not.toBeInTheDocument();
});

it("goes by the share of wins where the sport has no points, with a dash before the first game", () => {
  showRows(
    [
      mockStandingsRow("Reds", { points: null, winPct: 0.75 }),
      mockStandingsRow("Blues", { points: null, winPct: null }),
    ],
    { sportType: SportType.BASKETBALL },
  );

  expect(shownRows().map((cells) => cells.at(-1))).toEqual(["75%", "–"]);
  expect(screen.getByRole("columnheader", { name: "Win percentage" })).toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Points" })).not.toBeInTheDocument();
});

it("names its columns in full for a screen reader", () => {
  showRows([mockStandingsRow("Reds")]);

  for (const name of ["Place", "Team", "Games played", "Won", "Tied", "Lost"]) {
    expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
  }
  expect(screen.getByRole("rowheader", { name: "Reds" })).toBeInTheDocument();
});

it.each([
  [SportType.SOCCER, "Goals for", "Goals against", "Goal difference"],
  [SportType.BASKETBALL, "Points for", "Points against", "Point difference"],
  [SportType.BASEBALL, "Runs for", "Runs against", "Run difference"],
  [SportType.VOLLEYBALL, "Sets won", "Sets lost", "Set difference"],
])("calls the totals of %s by what its teams score", (sportType, ...names) => {
  showRows([mockStandingsRow("Reds", { aheadBy: AheadBy.SCORE_DIFFERENCE }), mockStandingsRow("Blues")], {
    sportType,
  });

  for (const name of names) {
    expect(screen.getByRole("columnheader", { name })).toBeInTheDocument();
  }
  expect(rowOf("Reds")).toHaveTextContent(names[2]);
  expect(rowOf("Blues")).not.toHaveTextContent(names[2]);
});

it("says that the games between equal teams decided, without naming the team below", () => {
  showRows([
    mockStandingsRow("Reds", { aheadBy: AheadBy.HEAD_TO_HEAD }),
    mockStandingsRow("Blues", { rank: 2 }),
  ]);

  expect(
    screen.getByRole("rowheader", { name: "Reds Above the next team: Games between them" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/why a team stands above the next one/)).toBeInTheDocument();
});

it("explains no mark where there is none", () => {
  showRows([mockStandingsRow("Reds")]);

  expect(screen.queryByText(/why a team stands above the next one/)).not.toBeInTheDocument();
});

it("marks the viewer's own team", () => {
  showRows([mockStandingsRow("Reds"), mockStandingsRow("Blues")], {
    ownTeams: [{ id: "team-Blues", division: null }],
  });

  expect(rowOf("Blues")).toHaveTextContent("Your team");
  expect(rowOf("Reds")).not.toHaveTextContent("Your team");
});

it("gives the one table of a season without divisions no name", () => {
  showRows([mockStandingsRow("Reds")]);

  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(tableNames()).toEqual([null]);
});

const first = mockSeasonTable([mockStandingsRow("Reds")], { id: "1", name: "Division 1" });
const second = mockSeasonTable([mockStandingsRow("Blues")], { id: "2", name: "Division 2" });
const others = mockSeasonTable([mockStandingsRow("Golds")]);

it("names the table of each division, and the last one of the teams in none", () => {
  show({ tables: [first, second, others] });

  const names = ["Division 1", "Division 2", "Other teams"];
  expect(tableNames()).toEqual(names);
  expect(screen.getAllByRole("heading").map(({ textContent }) => textContent)).toEqual(names);
  expect(screen.getAllByText(/Only confirmed results count/)).toHaveLength(1);
});

it("begins with the division of the viewer's own team", () => {
  show({
    tables: [first, second, others],
    ownTeams: [{ id: "team-Blues", division: { id: "2" } }],
  });

  expect(tableNames()).toEqual(["Division 2", "Division 1", "Other teams"]);
});

it("shows only the table of the chosen division, still under its name", () => {
  show({ tables: [first, second, others], divisionId: "2" });

  expect(tableNames()).toEqual(["Division 2"]);
});

it("says so under the name of a division without teams", () => {
  show({ tables: [first, { ...second, rows: [] }] });

  const empty = screen.getByRole("region", { name: "Division 2" });
  expect(within(empty).getByText("No teams yet")).toBeInTheDocument();
  expect(within(empty).queryByRole("table")).not.toBeInTheDocument();
});

it("says that there are no teams when no table has one", () => {
  show({ tables: [mockSeasonTable([])] });

  expect(screen.getByText("No teams yet")).toBeInTheDocument();
  expect(screen.queryByText(/Only confirmed results count/)).not.toBeInTheDocument();
});
