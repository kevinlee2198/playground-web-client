import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { TeamRecord } from "@/features/league/team-record";
import { mockTeamRecord } from "../../../tests/fixtures/mock-data/league";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Tables = React.ComponentProps<typeof TeamRecord>["tables"];

function show(tables: Tables) {
  renderWithMessages(<TeamRecord teamId="9" tables={tables} />);
}

it.each([
  [{ rank: 2, wins: 3, losses: 1, gamesPlayed: 4 }, "2nd · 3 wins, 1 loss"],
  [{ rank: 1, wins: 1, ties: 1, losses: 0, gamesPlayed: 2 }, "1st · 1 win, 1 tie, 0 losses"],
  [{ rank: 13, wins: 0, ties: 2, losses: 9, gamesPlayed: 11 }, "13th · 0 wins, 2 ties, 9 losses"],
  [{ rank: 23, wins: 0, losses: 11, gamesPlayed: 11 }, "23rd · 0 wins, 11 losses"],
])("shows %j as a sentence", (record, text) => {
  show([{ division: null, rows: [mockTeamRecord("9", record)] }]);

  expect(screen.getByText(text)).toBeInTheDocument();
});

const played = { rank: 2, wins: 3, losses: 1, gamesPlayed: 4 };
const other = mockTeamRecord("8", { rank: 1, wins: 4, gamesPlayed: 4 });

it.each([
  ["its division", { name: "Division 1" }, "2nd in Division 1 · 3 wins, 1 loss"],
  ["the teams in no division", null, "2nd among the other teams · 3 wins, 1 loss"],
])("says that the place is one among %s", (_what, division, text) => {
  show([
    { division: { name: "Division 2" }, rows: [other] },
    { division, rows: [other, mockTeamRecord("9", played)] },
  ]);

  expect(screen.getByText(text)).toBeInTheDocument();
});

it.each([
  ["has nothing confirmed yet", [mockTeamRecord("9")]],
  ["is not in the table", [other]],
])("names no place for a team that %s", (_what, rows) => {
  show([{ division: null, rows }]);

  expect(screen.getByText("No confirmed results yet")).toBeInTheDocument();
});
