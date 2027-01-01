import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  assertCompositeType,
  assertEnumType,
  buildSchema,
  getNamedType,
  isListType,
  isNonNullType,
  Kind,
  parse,
  print,
  validate,
  type GraphQLCompositeType,
  type GraphQLEnumType,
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

function actionsAbout(typeName: string): GraphQLEnumType {
  const type = assertCompositeType(schema.getType(typeName));
  return assertEnumType(getNamedType(schema.getField(type, "can")!.args[0].type));
}

const subscriptions = schema.getSubscriptionType()!.getFields();

type Question = {
  document: string;
  field: string;
  alias?: string;
  action: string;
  about: string;
  aboutListedGame: boolean;
};

function questionsIn([document, text]: [string, string]): Question[] {
  const { definitions } = parse(text);
  const fragments = new Map(
    definitions
      .filter((definition) => definition.kind === Kind.FRAGMENT_DEFINITION)
      .map((fragment) => [fragment.name.value, fragment]),
  );

  function questionsBelow(
    { selections }: SelectionSetNode,
    parent: GraphQLCompositeType,
    inList: boolean,
    inListedGame: boolean,
    rootField?: string,
  ): Question[] {
    const aboutListedGame = inListedGame || (inList && parent.name === "Game");
    return selections.flatMap((node) => {
      if (node.kind !== Kind.FIELD) {
        const fragment =
          node.kind === Kind.FRAGMENT_SPREAD ? fragments.get(node.name.value)! : node;
        const type = fragment.typeCondition
          ? assertCompositeType(schema.getType(fragment.typeCondition.name.value))
          : parent;
        return questionsBelow(fragment.selectionSet, type, inList, aboutListedGame, rootField);
      }
      const field = rootField ?? node.name.value;
      if (node.name.value === "can") {
        const action = (node.arguments ?? []).map(({ value }) => print(value)).join();
        const alias = node.alias?.value;
        return [{ document, field, alias, action, about: parent.name, aboutListedGame }];
      }
      if (!node.selectionSet) return [];
      const { type } = schema.getField(parent, node.name.value)!;
      return questionsBelow(
        node.selectionSet,
        assertCompositeType(getNamedType(type)),
        inList || isList(type),
        aboutListedGame,
        field,
      );
    });
  }

  return definitions
    .filter((definition) => definition.kind === Kind.OPERATION_DEFINITION)
    .flatMap(({ operation, selectionSet }) =>
      questionsBelow(selectionSet, schema.getRootType(operation)!, false, false),
    );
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

  const questions = documents.flatMap(questionsIn);

  it("ask can(action: …) under the alias can + the action", () => {
    const misnamed = questions.filter(({ alias, action }) => alias !== aliasOf(action));
    expect(misnamed).toEqual([]);
  });

  it("ask for every action of each enum they ask an action of, but those whose screen is not built yet", () => {
    const withoutAScreenYet = [
      "GameAction.CONFIRM_RESULT",
      "GameAction.DISPUTE_RESULT",
      "GameAction.FORFEIT",
      "GameAction.RECORD_WITHOUT_SCORE",
      "GameAction.REOPEN_RESULT",
      "GameAction.REPORT_RESULT",
      "GameAction.SETTLE_RESULT",
      "GameAction.WITHDRAW_RESULT",
      "GroupAction.ADD_MEMBER",
      "GroupAction.INVITE",
      "GroupAction.LEAVE",
    ];
    const asked = new Set(
      questions.map(({ about, action }) => `${actionsAbout(about).name}.${action}`),
    );
    const enums = new Set(questions.map(({ about }) => actionsAbout(about)));

    const actions = [...enums].flatMap((actionsOfOne) =>
      actionsOfOne.getValues().map(({ name }) => `${actionsOfOne.name}.${name}`),
    );
    expect(actions.filter((action) => !asked.has(action)).sort()).toEqual(withoutAScreenYet);
  });

  it("do not ask can(action: …) about a chat or its members in the list of chats or in an event", () => {
    expect(
      questions.filter(
        ({ about, field }) =>
          about.includes("ChatRoom") && (field === "chatRooms" || field in subscriptions),
      ),
      "can() reads every member of the chat it is asked about. Ask it only about the one open chat.",
    ).toEqual([]);
  });

  it.each(["ChatRoomDocument", "ChatRoomMembersDocument"])("%s asks what may be done to each member", (name) => {
    const aboutMembers = questions.filter(
      ({ document, about }) => document === name && about === "ChatRoomMember",
    );
    expect(aboutMembers.map(({ action }) => action)).toEqual(["REMOVE", "CHANGE_ROLE"]);
  });

  it("do not ask can(action: …) about the games of a list", () => {
    expect(
      questions.filter(({ aboutListedGame }) => aboutListedGame),
      "A list of games asks can(). Add batch reads to GameActions first, with a test that counts the statements.",
    ).toEqual([]);
  });
});
