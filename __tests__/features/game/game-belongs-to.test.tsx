import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { GameBelongsTo } from "@/features/game/game-belongs-to";
import {
  belongsToGroup,
  belongsToNothing,
  belongsToSeason,
} from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

it("leads from a league's game to its season", () => {
  renderWithMessages(<GameBelongsTo game={belongsToSeason} />);

  expect(screen.getByRole("link", { name: "City League · Fall 2026" })).toHaveAttribute(
    "href",
    "/league/7?season=71",
  );
});

const north = { leagueTeam: { division: { id: "n", name: "North" } } };
const south = { leagueTeam: { division: { id: "s", name: "South" } } };
const inNone = { leagueTeam: { division: null } };

it.each([
  ["names the division that both teams stand in", [north, north], "City League · Fall 2026 · North"],
  ["names none when the teams stand in two", [north, south], "City League · Fall 2026"],
  ["names none when one team stands in none", [north, inNone], "City League · Fall 2026"],
  ["names none when no team stands in one", [inNone, { leagueTeam: null }], "City League · Fall 2026"],
  ["names none for a game without teams", [], "City League · Fall 2026"],
])("%s", (_what, sides, name) => {
  renderWithMessages(<GameBelongsTo game={belongsToSeason} sides={sides} />);

  expect(screen.getByRole("link", { name })).toBeInTheDocument();
});

it("names the group, without a link because groups have no page yet", () => {
  renderWithMessages(<GameBelongsTo game={belongsToGroup} />);

  expect(screen.getByText("Tuesday Hoops")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
});

it.each([
  ["belongs to nothing", belongsToNothing],
  ["belongs to a league the viewer may not open", { ...belongsToSeason, league: null, season: null }],
  ["belongs to a group the viewer may not open", { ...belongsToGroup, group: null }],
])("shows nothing for a game that %s", (_what, game) => {
  const { container } = renderWithMessages(<GameBelongsTo game={game} />);

  expect(container).toBeEmptyDOMElement();
});
