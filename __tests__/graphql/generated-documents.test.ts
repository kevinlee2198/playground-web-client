import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  buildSchema,
  getNamedType,
  isEnumType,
  isInterfaceType,
  isListType,
  isNonNullType,
  isObjectType,
  Kind,
  parse,
  print,
  validate,
  visit,
  type DocumentNode,
  type GraphQLNamedType,
  type GraphQLOutputType,
  type SelectionSetNode,
} from "graphql";
import { describe, expect, it } from "vitest";

const GENERATED = /\.generated\.ts$/;

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

const files = globSync("src/**/*.{ts,tsx}");
const modules = await Promise.all(
  files
    .filter((file) => GENERATED.test(file))
    .map((file): Promise<Record<string, unknown>> => import(path.resolve(file))),
);
const documents = modules
  .flatMap((module) => Object.entries(module))
  .filter((entry): entry is [string, string] => entry[0].endsWith("Document"));

function aliasOf(action: string): string {
  const words = action.toLowerCase().split("_");
  return `can${words.map((word) => word[0].toUpperCase() + word.slice(1)).join("")}`;
}

function isList(type: GraphQLOutputType): boolean {
  return isListType(isNonNullType(type) ? type.ofType : type);
}

function asksAboutListedGame(document: DocumentNode): boolean {
  const fragments = new Map(
    document.definitions
      .filter((definition) => definition.kind === Kind.FRAGMENT_DEFINITION)
      .map((fragment) => [fragment.name.value, fragment]),
  );

  function asks(
    { selections }: SelectionSetNode,
    parent: GraphQLNamedType | null | undefined,
    inList: boolean,
    inListedGame: boolean,
  ): boolean {
    const listed = inListedGame || (inList && parent?.name === "Game");
    return selections.some((node) => {
      if (node.kind !== Kind.FIELD) {
        const fragment =
          node.kind === Kind.FRAGMENT_SPREAD ? fragments.get(node.name.value)! : node;
        const type = fragment.typeCondition
          ? schema.getType(fragment.typeCondition.name.value)
          : parent;
        return asks(fragment.selectionSet, type, inList, listed);
      }
      if (node.name.value === "can") return listed;
      if (!node.selectionSet) return false;
      const { type } = fieldOf(parent, node.name.value);
      return asks(node.selectionSet, getNamedType(type), inList || isList(type), listed);
    });
  }

  return document.definitions.some(
    (definition) =>
      definition.kind === Kind.OPERATION_DEFINITION &&
      asks(definition.selectionSet, schema.getRootType(definition.operation), false, false),
  );
}

function fieldOf(parent: GraphQLNamedType | null | undefined, name: string) {
  if (!isObjectType(parent) && !isInterfaceType(parent)) throw new Error(`No fields on ${parent}`);
  return parent.getFields()[name];
}

describe("generated documents", () => {
  it("exist", () => {
    expect(documents).not.toEqual([]);
  });

  it("are all used by code", () => {
    const code = files
      .filter((file) => !GENERATED.test(file))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");

    const unused = documents.filter(([name]) => !new RegExp(`\\b${name}\\b`).test(code));
    expect(unused.map(([name]) => name)).toEqual([]);
  });

  it.each(documents)("%s is complete and fits the schema", (_name, text) => {
    expect(validate(schema, parse(text)).map(({ message }) => message)).toEqual([]);
  });

  const questions = documents.flatMap(([name, text]) => {
    const asked: { name: string; alias?: string; action: string }[] = [];
    visit(parse(text), {
      Field: ({ name: field, alias, arguments: given = [] }) => {
        if (field.value !== "can") return;
        asked.push({ name, alias: alias?.value, action: given.map(({ value }) => print(value)).join() });
      },
    });
    return asked;
  });

  it("ask can(action: …) under the alias can + the action", () => {
    const misnamed = questions.filter(({ alias, action }) => alias !== aliasOf(action));
    expect(misnamed).toEqual([]);
  });

  it("ask for every action the schema has", () => {
    const actions = schema.getType("Action");
    const values = isEnumType(actions) ? actions.getValues().map(({ name }) => name) : [];
    const asked = new Set(questions.map(({ action }) => action));

    expect(values).not.toEqual([]);
    expect(values.filter((value) => !asked.has(value))).toEqual([]);
  });

  it("do not ask can(action: …) about the games of a list", () => {
    const asking = documents.filter(([, text]) => asksAboutListedGame(parse(text)));
    expect(
      asking.map(([name]) => name),
      "A list of games asks can(). Add batch reads to GameActions first, with a test that counts the statements.",
    ).toEqual([]);
  });
});
