import { describe, expect, it } from "vitest";
import { gameQueryFields } from "@/app/[locale]/game/[id]/load-game";
import { userRefFragment } from "@/lib/graphql-fragments";
import { validateOperation } from "../../helpers/schema-contract";

describe("gameQueryFields", () => {
  it("validates as a game query", () => {
    expect(
      validateOperation("query", {
        game: { ...gameQueryFields, __args: { id: "1" } },
      }),
    ).toEqual([]);
  });

  it("selects origin, the three recording fields and the recording with its recorder", () => {
    expect(gameQueryFields).toMatchObject({
      origin: true,
      startDay: true,
      scoreRecorded: true,
      shareToken: true,
      recording: { recordedAt: true, recordedBy: userRefFragment },
    });
  });

  it("does not select selfRemovedUsers", () => {
    expect(gameQueryFields).not.toHaveProperty("selfRemovedUsers");
  });
});
