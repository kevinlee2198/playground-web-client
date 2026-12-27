import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { GameRulesLine } from "@/components/game/game-rules-line";
import { SportType } from "@/graphql/enums.generated";
import type { GameMetadataFragment } from "@/graphql/game.generated";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";

type Metadata<Name extends GameMetadataFragment["__typename"]> = Extract<
  GameMetadataFragment,
  { __typename: Name }
>;

const baseball = (innings: number | null): Metadata<"BaseballGameMetadata"> => ({
  __typename: "BaseballGameMetadata",
  innings,
});
const basketball = (periods: number | null): Metadata<"BasketballGameMetadata"> => ({
  __typename: "BasketballGameMetadata",
  basketballFormat: "FIVE_ON_FIVE",
  periods,
});
const football = (periods: number | null): Metadata<"FootballGameMetadata"> => ({
  __typename: "FootballGameMetadata",
  footballFormat: "FLAG_FOOTBALL",
  periods,
});
const tennis = (
  rules: Partial<Metadata<"TennisGameMetadata">> = {},
): Metadata<"TennisGameMetadata"> => ({
  __typename: "TennisGameMetadata",
  tennisFormat: "SINGLES",
  tennisBestOf: null,
  tiebreakFinalSet: null,
  ...rules,
});
const pickleball = (
  rules: Partial<Metadata<"PickleballGameMetadata">> = {},
): Metadata<"PickleballGameMetadata"> => ({
  __typename: "PickleballGameMetadata",
  pickleballFormat: "DOUBLES",
  pickleballBestOf: null,
  pointsPerGame: null,
  winByTwo: null,
  scoringType: null,
  ...rules,
});
const volleyball = (
  rules: Partial<Metadata<"VolleyballGameMetadata">> = {},
): Metadata<"VolleyballGameMetadata"> => ({
  __typename: "VolleyballGameMetadata",
  volleyballFormat: "INDOOR",
  volleyballBestOf: null,
  pointsPerSet: null,
  pointsPerFinalSet: null,
  winByTwo: null,
  ...rules,
});

const soccer = (
  periods: number | null,
  minutesPerPeriod: number | null,
): Metadata<"SoccerGameMetadata"> => ({
  __typename: "SoccerGameMetadata",
  soccerFormat: "SEVEN_ON_SEVEN",
  periods,
  minutesPerPeriod,
});

const LINES: Record<SportType, [string, GameMetadataFragment][]> = {
  BASEBALL: [
    ["9 innings", baseball(9)],
    ["1 inning", baseball(1)],
  ],
  BASKETBALL: [
    ["1 period", basketball(1)],
    ["2 halves", basketball(2)],
  ],
  FOOTBALL: [
    ["3 periods", football(3)],
    ["4 quarters", football(4)],
  ],
  TENNIS: [
    [
      "Best of 3 sets · Tiebreak in the final set",
      tennis({ tennisBestOf: 3, tiebreakFinalSet: true }),
    ],
    ["Tiebreak in the final set", tennis({ tiebreakFinalSet: true })],
  ],
  PICKLEBALL: [
    [
      "Best of 3 games · Games to 11 · Rally scoring · Win by 2",
      pickleball({ pickleballBestOf: 3, pointsPerGame: 11, winByTwo: true, scoringType: "RALLY" }),
    ],
    ["1 game · Side-out scoring", pickleball({ pickleballBestOf: 1, scoringType: "SIDE_OUT" })],
  ],
  VOLLEYBALL: [
    [
      "Best of 5 sets · Sets to 25 · Final set to 15 · Win by 2",
      volleyball({
        volleyballBestOf: 5,
        pointsPerSet: 25,
        pointsPerFinalSet: 15,
        winByTwo: true,
      }),
    ],
    ["Sets to 21", volleyball({ pointsPerSet: 21 })],
    ["1 set", volleyball({ volleyballBestOf: 1 })],
  ],
  SOCCER: [
    ["2 halves · 25-minute periods", soccer(2, 25)],
    ["2 halves", soccer(2, null)],
    ["25-minute periods", soccer(null, 25)],
  ],
};

const NOTHING_CHOSEN: Record<SportType, GameMetadataFragment> = {
  BASEBALL: baseball(null),
  BASKETBALL: basketball(null),
  FOOTBALL: football(null),
  TENNIS: tennis(),
  PICKLEBALL: pickleball(),
  VOLLEYBALL: volleyball(),
  SOCCER: soccer(null, null),
};

function renderLine(sportType: SportType, metadata: GameMetadataFragment) {
  return renderWithMessages(<GameRulesLine sportType={sportType} metadata={metadata} />);
}

describe("GameRulesLine", () => {
  it.each(
    Object.values(SportType).flatMap((sportType) =>
      LINES[sportType].map(([line, metadata]) => [sportType, line, metadata] as const),
    ),
  )("says of a %s game: %s", (sportType, line, metadata) => {
    renderLine(sportType, metadata);

    const rules = screen.getByRole("list", { name: "Game Rules" });
    expect(Array.from(rules.children, (rule) => rule.textContent).join(" ")).toBe(line);
  });

  it.each<[string, SportType, GameMetadataFragment]>([
    ...Object.values(SportType).map(
      (sportType) =>
        [sportType, sportType, NOTHING_CHOSEN[sportType]] satisfies [
          string,
          SportType,
          GameMetadataFragment,
        ],
    ),
    ["tennis with its switch off", "TENNIS", tennis({ tiebreakFinalSet: false })],
    [
      "pickleball with its switch off and a scoring type the app does not know",
      "PICKLEBALL",
      pickleball({ winByTwo: false, scoringType: "FREESTYLE" as never }),
    ],
    ["a sport the app does not know", unknownSport.sportType, unknownSport.metadata],
  ])("adds nothing to the page when nobody chose a rule: %s", (_case, sportType, metadata) => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(renderLine(sportType, metadata).container).toBeEmptyDOMElement();
    expect(reported).not.toHaveBeenCalled();
  });

  it("keeps the dots from screen readers", () => {
    renderLine("TENNIS", tennis({ tennisBestOf: 5, tiebreakFinalSet: true }));

    const dots = screen.getAllByText("·");
    expect(dots).toHaveLength(1);
    expect(dots[0]).toHaveAttribute("aria-hidden", "true");
  });
});
