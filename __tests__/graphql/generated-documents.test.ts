import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { buildSchema, parse, validate } from "graphql";
import { describe, expect, it } from "vitest";

const GENERATED = /\.generated\.ts$/;

const files = globSync("src/**/*.{ts,tsx}");
const modules = await Promise.all(
  files
    .filter((file) => GENERATED.test(file))
    .map((file): Promise<Record<string, unknown>> => import(path.resolve(file))),
);
const documents = modules
  .flatMap((module) => Object.entries(module))
  .filter((entry): entry is [string, string] => entry[0].endsWith("Document"));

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

  const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

  it.each(documents)("%s is complete and fits the schema", (_name, text) => {
    expect(validate(schema, parse(text)).map(({ message }) => message)).toEqual([]);
  });
});
