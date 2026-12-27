import { readFileSync } from "node:fs";
import { buildSchema, parse, validate } from "graphql";
import { jsonToGraphQLQuery } from "json-to-graphql-query";

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));

/** Validate a json-to-graphql-query selection against the schema. Returns error messages; [] = valid. */
export function validateOperation(
  kind: "query" | "mutation" | "subscription",
  selection: Record<string, unknown>,
): string[] {
  const document = jsonToGraphQLQuery({ [kind]: selection });
  return validate(schema, parse(document)).map((e) => e.message);
}
