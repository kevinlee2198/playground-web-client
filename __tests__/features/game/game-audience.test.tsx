import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { GameAudience } from "@/features/game/game-audience";
import { GameVisibility } from "@/graphql/enums.generated";
import {
  belongsToGroup,
  belongsToNothing,
  belongsToSeason,
} from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { PUBLIC, PROTECTED, LINK, PRIVATE } = GameVisibility;

it.each([
  ["a public game", PUBLIC, belongsToNothing, "Everyone"],
  ["a public game of a group", PUBLIC, belongsToGroup, "Everyone"],
  ["a public game of a league", PUBLIC, belongsToSeason, "Everyone"],
  ["a game joined by invitation", PROTECTED, belongsToNothing, "Everyone, joining by invitation"],
  ["a game with a link", LINK, belongsToGroup, "Anyone with the link"],
  ["a private game", PRIVATE, belongsToNothing, "Only the people in this game"],
  ["a group's game", PRIVATE, belongsToGroup, "Only Tuesday Hoops"],
  ["a league's game", PRIVATE, belongsToSeason, "Only City League"],
  [
    "a game of a group the viewer may not open",
    PRIVATE,
    { ...belongsToGroup, group: null },
    "Only the group",
  ],
  [
    "a closed league's game, to a stand-in",
    PRIVATE,
    { ...belongsToSeason, league: null, season: null },
    "Only the league",
  ],
])("says who can see %s", (_what, visibility, home, audience) => {
  renderWithMessages(<GameAudience game={{ ...home, visibility }} />);

  expect(screen.getByText(`Who can see this: ${audience}`)).toBeInTheDocument();
});

it("shows nothing for a visibility it does not know", () => {
  const { container } = renderWithMessages(
    <GameAudience game={{ ...belongsToNothing, visibility: "SECRET" as GameVisibility }} />,
  );

  expect(container).toBeEmptyDOMElement();
});
