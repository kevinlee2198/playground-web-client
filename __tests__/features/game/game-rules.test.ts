import { readFileSync } from "node:fs";
import { assertInputObjectType, buildSchema } from "graphql";
import { expect, it } from "vitest";
import { SportType } from "@/graphql/enums.generated";
import { getRules } from "@/features/game/game-rules";

const schema = buildSchema(readFileSync("schema.graphqls", "utf8"));
const settings = assertInputObjectType(schema.getType("GameMetadataInput")).getFields();

it.each(Object.values(SportType))("offers every rule the backend has for %s", (sport) => {
  const rules = assertInputObjectType(settings[sport.toLowerCase()].type).getFields();

  expect(getRules(sport).map(({ name }) => name).toSorted()).toEqual(Object.keys(rules).toSorted());
});
