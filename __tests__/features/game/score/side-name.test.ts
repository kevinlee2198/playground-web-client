import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { enteredNameOf, sideName } from "@/features/game/score/side-name";
import { ParticipationType } from "@/graphql/enums.generated";
import messages from "../../../../messages/en.json";

const { TEAM, INDIVIDUAL } = ParticipationType;
const t = createTranslator({ locale: "en", messages });

function side(name: string | null, ...names: (string | null)[]) {
  return { name, athletes: names.map((athlete) => ({ person: { name: athlete } })) };
}

describe("the name of a side", () => {
  it.each([
    ["a team with a name", side("Red Dragons", "Alice"), TEAM, "Red Dragons"],
    ["a team of one", side(null, "Alice"), TEAM, "Alice"],
    ["a team whose name is empty", side("", "Alice"), TEAM, "Alice"],
    ["a team of two", side(null, "Alice", "Gus"), TEAM, "Alice & Gus"],
    ["a team of three", side(null, "Alice", "Bob", "Carol"), TEAM, "Alice, Bob +1"],
    ["a team of four", side(null, "Alice", "Bob", "Carol", "Dan"), TEAM, "Alice, Bob +2"],
    ["one athlete and one without a name", side(null, "Ann", null), TEAM, "Ann +1"],
    ["two athletes and one without a name", side(null, "Ann", "Bob", null), TEAM, "Ann, Bob +1"],
    ["a team in which nobody has a name", side(null, null, null), TEAM, "Unnamed Team"],
    ["a team nobody is on", side(null), TEAM, "Unnamed Team"],
    ["an athlete in singles", side(null, "Alice"), INDIVIDUAL, "Alice"],
    ["an athlete without a name in singles", side(null, null), INDIVIDUAL, "Athlete"],
    ["a side somebody left in singles", side(null), INDIVIDUAL, "Athlete"],
  ])("of %s", (_who, of, participationType, name) => {
    expect(sideName(of, participationType, t)).toBe(name);
  });

  it("is one that people entered only when the team or somebody on it has one", () => {
    expect(enteredNameOf(side("Red Dragons"))).toBe("Red Dragons");
    expect(enteredNameOf(side(null, "Alice", null))).toBe("Alice +1");
    expect(enteredNameOf(side(null, null))).toBeNull();
  });
});
