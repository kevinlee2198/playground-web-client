import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { GameRulesLine } from "@/components/game/game-rules-line";
import type { SportType } from "@/graphql/enums.generated";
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

function renderLine(sportType: SportType, metadata: GameMetadataFragment) {
  return renderWithMessages(<GameRulesLine sportType={sportType} metadata={metadata} />);
}

describe("GameRulesLine", () => {
  it.each<[string, SportType, GameMetadataFragment]>([
    ["9 innings", "BASEBALL", baseball(9)],
    ["1 inning", "BASEBALL", baseball(1)],
    ["1 period", "BASKETBALL", basketball(1)],
    ["2 halves", "BASKETBALL", basketball(2)],
    ["3 periods", "FOOTBALL", football(3)],
    ["4 quarters", "FOOTBALL", football(4)],
    [
      "Best of 3 sets · Tiebreak in the final set",
      "TENNIS",
      tennis({ tennisBestOf: 3, tiebreakFinalSet: true }),
    ],
    ["Tiebreak in the final set", "TENNIS", tennis({ tiebreakFinalSet: true })],
    [
      "Best of 3 games · Games to 11 · Rally scoring · Win by 2",
      "PICKLEBALL",
      pickleball({ pickleballBestOf: 3, pointsPerGame: 11, winByTwo: true, scoringType: "RALLY" }),
    ],
    [
      "1 game · Side-out scoring",
      "PICKLEBALL",
      pickleball({ pickleballBestOf: 1, scoringType: "SIDE_OUT" }),
    ],
    [
      "Best of 5 sets · Sets to 25 · Final set to 15 · Win by 2",
      "VOLLEYBALL",
      volleyball({
        volleyballBestOf: 5,
        pointsPerSet: 25,
        pointsPerFinalSet: 15,
        winByTwo: true,
      }),
    ],
    ["Sets to 21", "VOLLEYBALL", volleyball({ pointsPerSet: 21 })],
    ["1 set", "VOLLEYBALL", volleyball({ volleyballBestOf: 1 })],
  ])("says %s", (line, sportType, metadata) => {
    renderLine(sportType, metadata);

    const rules = screen.getByRole("list", { name: "Game rules" });
    expect(Array.from(rules.children, (rule) => rule.textContent).join(" ")).toBe(line);
  });

  it.each<[string, SportType, GameMetadataFragment]>([
    ["baseball", "BASEBALL", baseball(null)],
    ["basketball", "BASKETBALL", basketball(null)],
    ["football", "FOOTBALL", football(null)],
    ["tennis", "TENNIS", tennis()],
    ["tennis with its switch off", "TENNIS", tennis({ tiebreakFinalSet: false })],
    ["pickleball", "PICKLEBALL", pickleball()],
    [
      "pickleball with its switch off and a scoring type the app does not know",
      "PICKLEBALL",
      pickleball({ winByTwo: false, scoringType: "FREESTYLE" as never }),
    ],
    ["volleyball", "VOLLEYBALL", volleyball()],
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
