import { buildSchema, type FragmentDefinitionNode, parse } from "graphql";
import { describe, expect, it } from "vitest";
import { plugin } from "../../codegen/typed-documents.mjs";

const schema = buildSchema("type Query { id: ID }");

async function generate(sdl: string, external = "") {
  const externalFragments = external
    ? parse(external).definitions.map((node) => ({
        name: (node as FragmentDefinitionNode).name.value,
        node: node as FragmentDefinitionNode,
      }))
    : [];
  const output = await plugin(schema, [{ document: parse(sdl) }], { externalFragments });
  if (typeof output === "string") throw new Error("expected a prepend and a content");
  return output;
}

describe("typed-documents plugin", () => {
  it("writes each operation as one plain string with its generated types", async () => {
    expect(
      await generate("query Game($id: ID!) { game(id: $id) { id } } mutation EndGame { end }"),
    ).toEqual({
      prepend: ['import type { TypedDocument } from "@/lib/graphql/typed-document";'],
      content: [
        'export const GameDocument = "query Game($id:ID!){game(id:$id){id}}" as TypedDocument<GameQuery, GameQueryVariables>;',
        'export const EndGameDocument = "mutation EndGame{end}" as TypedDocument<EndGameMutation, EndGameMutationVariables>;',
      ].join("\n\n"),
    });
  });

  it("adds fragments that other fragments spread, once each, from any file", async () => {
    const { content } = await generate(
      "query Q { a { ...B } c { ...B } } fragment B on T { ...A }",
      "fragment A on T { id } fragment Unused on T { id }",
    );

    expect(content).toContain(
      '"query Q{a{...B}c{...B}}fragment A on T{id}fragment B on T{...A}"',
    );
  });

  it("orders fragments by name, whatever order they are spread in", async () => {
    const fragments = "fragment A on T { id } fragment B on T { id }";
    const [first, second] = await Promise.all([
      generate(`query Q { a { ...A ...B } } ${fragments}`),
      generate(`query Q { a { ...B ...A } } ${fragments}`),
    ]);

    const ordered = "fragment A on T{id}fragment B on T{id}";
    expect(first.content).toContain(ordered);
    expect(second.content).toContain(ordered);
  });

  it("refuses an operation without a name", async () => {
    await expect(generate("{ id }")).rejects.toThrow("Every operation needs a name");
  });

  it("refuses a fragment nobody defines", async () => {
    await expect(generate("query Q { ...Missing }")).rejects.toThrow("Unknown fragment Missing");
  });

  it("writes nothing but types for a file with only fragments", async () => {
    expect(await generate("fragment A on T { id }")).toEqual({ prepend: [], content: "" });
  });
});
