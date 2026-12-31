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
