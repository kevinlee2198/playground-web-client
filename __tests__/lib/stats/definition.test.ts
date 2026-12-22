import {
  ratio,
  statText,
  type ComputedColumn,
  type NumberFormatter,
} from "@/lib/stats/definition";
import { describe, expect, it } from "vitest";

const formatter: NumberFormatter = {
  number: (value, options) => new Intl.NumberFormat("en", options).format(value),
};

const row = {
  id: "1",
  user: {
    __typename: "User" as const,
    id: "7",
    displayName: "Alice",
    username: "alice",
    profilePicture: null,
  },
  made: null,
  attempted: 5,
  share: 0.4567,
  average: 3.456,
};

describe("statText", () => {
  it("shows a raw count for a field without a format", () => {
    expect(statText({ kind: "field", key: "attempted" }, row, formatter)).toBe("5");
  });

  it("formats a field as a percentage with at most one decimal", () => {
    expect(
      statText({ kind: "field", key: "share", format: { style: "percent" } }, row, formatter),
    ).toBe("45.7%");
  });

  it("formats a field with a fixed number of decimals", () => {
    expect(
      statText(
        { kind: "field", key: "average", format: { style: "decimal", digits: 2 } },
        row,
        formatter,
      ),
    ).toBe("3.46");
  });

  it("returns nothing for a missing field", () => {
    expect(statText({ kind: "field", key: "made" }, row, formatter)).toBeNull();
  });

  it("counts a missing half of made/attempted as zero", () => {
    expect(
      statText(
        { kind: "madeAttempted", label: "shots", made: "made", attempted: "attempted" },
        row,
        formatter,
      ),
    ).toBe("0/5");
  });

  it("returns nothing for made/attempted when both are missing", () => {
    expect(
      statText(
        { kind: "madeAttempted", label: "shots", made: "made", attempted: "made" },
        row,
        formatter,
      ),
    ).toBeNull();
  });

  it("formats a computed value and returns nothing when it cannot be computed", () => {
    type Row = Omit<typeof row, "made"> & { made: number | null };
    const rate: ComputedColumn<Row, string> = {
      kind: "computed",
      label: "rate",
      value: (r) => ratio(r.made, r.attempted),
      format: { style: "percent" },
    };
    expect(statText<never, Row>(rate, row, formatter)).toBeNull();
    expect(statText<never, Row>(rate, { ...row, made: 2 }, formatter)).toBe("40%");
  });
});

describe("ratio", () => {
  it("divides two values", () => {
    expect(ratio(3, 4)).toBe(0.75);
  });

  it("has no value when either side is missing or the denominator is zero", () => {
    expect(ratio(null, 4)).toBeNull();
    expect(ratio(3, null)).toBeNull();
    expect(ratio(3, 0)).toBeNull();
  });
});
