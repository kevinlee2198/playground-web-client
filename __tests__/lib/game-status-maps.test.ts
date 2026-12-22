import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { GameStatus } from "@/graphql/enums.generated";
import { GameStatusBadgeVariant } from "@/lib/constants";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "game" });

describe("GameStatus", () => {
  it("lists every backend status in order", () => {
    expect(Object.values(GameStatus)).toEqual([
      "SCHEDULED",
      "IN_PROGRESS",
      "COMPLETE",
      "FINALIZED",
      "CANCELLED",
      "FORFEITED",
    ]);
  });

  it.each(Object.values(GameStatus))("%s has a badge variant", (status) => {
    expect(GameStatusBadgeVariant[status]).toBeDefined();
  });

  it.each([
    [GameStatus.SCHEDULED, "Upcoming", "Game not yet started"],
    [GameStatus.IN_PROGRESS, "Live", "Game in progress"],
    [GameStatus.COMPLETE, "Final", "Game finished, final score"],
    [GameStatus.FINALIZED, "Finalized", "Game results finalized"],
    [GameStatus.CANCELLED, "Cancelled", "Game cancelled"],
    [GameStatus.FORFEITED, "Forfeited", "Game forfeited"],
  ])("%s reads %s, and %s to a screen reader", (status, name, ariaLabel) => {
    expect(t(`status.${status}`)).toBe(name);
    expect(t(`statusAriaLabel.${status}`)).toBe(ariaLabel);
  });
});
