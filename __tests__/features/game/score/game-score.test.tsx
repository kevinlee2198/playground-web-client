import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { GameScore } from "@/features/game/score/game-score";
import type { ScoreOutcome } from "@/features/game/score/result-words";
import { sidesScore } from "@/features/game/score/side-scores";
import type { SideScoreFragment } from "@/graphql/game.generated";
import { pointsScore, setsScore, tennisScore } from "../../../../tests/fixtures/mock-data/games";
import { emulateReducedMotion } from "../../../helpers/reduced-motion";
import { WithMessages } from "../../../helpers/render-with-messages";

function gameScore(a: SideScoreFragment, b: SideScoreFragment, outcome: ScoreOutcome = null) {
  const score = sidesScore(a, b);
  if (!score) throw new Error("The sides have no score");
  return (
    <GameScore
      score={score}
      nameA="Team A"
      nameB="Team B"
      statusPill={<span>Live</span>}
      outcome={outcome}
    />
  );
}

function pills(container: HTMLElement) {
  return Array.from(container.querySelectorAll(".rounded-full"), (pill) => pill.textContent);
}

describe("GameScore", () => {
  it("shows both names, both totals and the status, without pills for points", () => {
    const { container } = render(gameScore(pointsScore(45), pointsScore(0)), {
      wrapper: WithMessages,
    });

    expect(container).toHaveTextContent(/^Team A45LiveTeam B0$/);
    expect(pills(container)).toEqual([]);
  });

  it("shows a pill for each set", () => {
    const { container } = render(gameScore(setsScore(2, [25, 25]), setsScore(0, [20, 18])), {
      wrapper: WithMessages,
    });

    expect(pills(container)).toEqual(["25-20", "25-18"]);
  });

  it("shows the loser's tiebreak points after a 7–6 set", () => {
    const { container } = render(
      gameScore(tennisScore(2, [7, [6, 4], 6]), tennisScore(1, [[6, 5], 7, 3])),
      { wrapper: WithMessages },
    );

    expect(pills(container)).toEqual(["7-6(5)", "6(4)-7", "6-3"]);
  });

  it.each([
    ["a", "Team A", "45"],
    ["b", "Team B", "38"],
  ] as const)("marks side %s, %s, as the winner when it won", (outcome, name, total) => {
    render(gameScore(pointsScore(45), pointsScore(38), outcome), { wrapper: WithMessages });

    expect(screen.getByText("Winner").closest("p")).toHaveTextContent(name);
    expect(screen.getByText(total).closest("p")).toHaveClass("text-primary");
  });

  it("favours no side without a result", () => {
    render(gameScore(pointsScore(45), pointsScore(38)), { wrapper: WithMessages });

    expect(screen.getByText("45").closest("p")).not.toHaveClass("text-primary");
  });

  it("rolls the total and the set that changed, and no other number", () => {
    emulateReducedMotion(false);
    Element.prototype.animate = () =>
      ({ finished: new Promise(() => {}), cancel: () => {} }) as unknown as Animation;
    onTestFinished(() => {
      cleanup();
      vi.unstubAllGlobals();
      Reflect.deleteProperty(Element.prototype, "animate");
    });
    const { container, rerender } = render(gameScore(setsScore(0, [24]), setsScore(0, [20])), {
      wrapper: WithMessages,
    });

    rerender(gameScore(setsScore(1, [25]), setsScore(0, [20])));

    const rolling = Array.from(
      container.querySelectorAll("[aria-hidden='true']:has(> * > [data-roll])"),
      (number) => number.parentElement?.firstChild?.nodeValue,
    );
    expect(rolling).toEqual(["1", "25"]);
  });
});
