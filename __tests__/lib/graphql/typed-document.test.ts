import { describe, expect, it } from "vitest";
import { isMutation } from "@/lib/graphql/typed-document";

describe("isMutation", () => {
  it.each([
    ["a named mutation", "mutation Leave{leave}"],
    ["a mutation without a name", "mutation{leave}"],
    ["whitespace first", "\n\t  mutation Leave{leave}"],
    ["commas first", ",, ,mutation Leave{leave}"],
    ["comment lines first", "# query Me\r\n  # another, line\n,mutation Leave{leave}"],
  ])("is true for %s", (_what, document) => {
    expect(isMutation(document)).toBe(true);
  });

  it.each([
    ["a query", "query Me{me{id}}"],
    ["a query without a keyword", "{me{id}}"],
    ["a query whose comment names a mutation", "# mutation Leave\nquery Me{me{id}}"],
    ["a query that starts with the word", "query mutation{me{id}}"],
    ["a longer word", "mutations"],
    ["nothing but a long comment", "#".repeat(50_000)],
  ])("is false for %s", (_what, document) => {
    expect(isMutation(document)).toBe(false);
  });
});
