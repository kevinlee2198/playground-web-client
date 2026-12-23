import { describe, expect, it } from "vitest";
import { parseClassification } from "@/lib/graphql/error-classification";

describe("parseClassification", () => {
  it.each([
    "BAD_REQUEST",
    "FORBIDDEN",
    "INTERNAL_ERROR",
    "NOT_FOUND",
    "UNAUTHORIZED",
    "UNAVAILABLE",
  ])("knows %s", (classification) => {
    expect(parseClassification(classification)).toBe(classification);
  });

  it.each([
    ["another word", "ValidationError"],
    ["other letters", "forbidden"],
    ["nothing", undefined],
    ["null", null],
    ["a list", ["FORBIDDEN"]],
  ])("reads %s as an internal error", (_what, value) => {
    expect(parseClassification(value)).toBe("INTERNAL_ERROR");
  });
});
