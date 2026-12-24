// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { isMutation } from "@/lib/graphql/typed-document";

type Kind = "action" | "read";

const SRC = path.resolve(import.meta.dirname, "../../src");

const READS = ["exchange", "authExchange", "readFor", "readToken", "query", "authQuery"];

const CHECKS_WHAT_WAS_ENTERED: Record<string, string[]> = {
  "app/[locale]/game/media-actions.ts": ["ResolveUrlDocument"],
};

const NOT_YET_CONVERTED: Record<string, string[]> = {
  "app/[locale]/chat/actions.ts": ["authQuery"],
  "app/[locale]/feed/actions.ts": ["FeedGamesDocument"],
  "app/[locale]/game/actions.ts": [
    "GameMembersDocument",
    "MoreGameMediaDocument",
    "MoreGamesDocument",
  ],
  "app/[locale]/game/invitation-actions.ts": ["GameInvitationsDocument"],
  "app/[locale]/settings/actions.ts": ["BlockedUsersDocument", "UserPreferencesDocument"],
  "app/[locale]/settings/follow-requests/actions.ts": ["FollowRequestsDocument"],
  "app/[locale]/user/[username]/actions.ts": ["authQuery"],
  "components/auth/actions.ts": ["readToken"],
  "components/search/actions.ts": ["authQuery", "query"],
};

const ALLOWED = { ...NOT_YET_CONVERTED, ...CHECKS_WHAT_WAS_ENTERED };

const generated = await Promise.all(
  globSync("**/*.generated.ts", { cwd: SRC }).map(
    (file): Promise<Record<string, string>> => import(path.join(SRC, file)),
  ),
);
const documents = new Map(
  generated.flatMap(Object.entries<string>).filter(([name]) => name.endsWith("Document")),
);

function parse(source: string) {
  return ts.createSourceFile("file.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function isActionFile(source: string) {
  const [first] = parse(source).statements;
  return (
    first !== undefined &&
    ts.isExpressionStatement(first) &&
    ts.isStringLiteral(first.expression) &&
    first.expression.text === "use server"
  );
}

function generatedFilesTakenWhole(file: ts.SourceFile) {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    let from: ts.Expression | undefined;
    if (ts.isNamespaceImport(node) && !node.parent.isTypeOnly) {
      from = node.parent.parent.moduleSpecifier;
    } else if (ts.isExportDeclaration(node) && !node.isTypeOnly) {
      from = node.moduleSpecifier;
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      from = node.arguments[0];
    }
    if (from && ts.isStringLiteralLike(from) && from.text.endsWith(".generated")) {
      found.push(from.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

function importedValues(file: ts.SourceFile) {
  return file.statements
    .filter(ts.isImportDeclaration)
    .flatMap(({ importClause }) => {
      const bindings = importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings) || importClause.isTypeOnly) return [];
      return bindings.elements
        .filter(({ isTypeOnly }) => !isTypeOnly)
        .map(({ name, propertyName }) => (propertyName ?? name).text);
    });
}

function problemsOf(source: string, kind: Kind): string[] {
  const file = parse(source);
  const wrongValues = importedValues(file).filter((name) => {
    const document = documents.get(name);
    if (document) return isMutation(document) !== (kind === "action");
    return kind === "action" && READS.includes(name);
  });
  return [...wrongValues, ...generatedFilesTakenWhole(file)].sort();
}

function sourceOf(file: string) {
  return readFileSync(path.join(SRC, file), "utf8");
}

const actionFiles = globSync("**/*.{ts,tsx}", { cwd: SRC })
  .filter((file) => isActionFile(sourceOf(file)))
  .sort();

const readFiles = globSync("app/api/read/**/*.{ts,tsx}", {
  cwd: SRC,
  exclude: ["**/*.generated.ts"],
}).sort();

describe("the server actions of the app", () => {
  it("include every file that may still read", () => {
    expect(actionFiles).toEqual(expect.arrayContaining(Object.keys(ALLOWED)));
  });

  it.each(actionFiles)("%s only changes", (file) => {
    expect(problemsOf(sourceOf(file), "action")).toEqual(ALLOWED[file] ?? []);
  });
});

describe("the read routes of the app", () => {
  it.each(readFiles)("%s only reads", (file) => {
    expect(problemsOf(sourceOf(file), "read")).toEqual([]);
  });
});

describe("the check itself", () => {
  const QUERY =
    'import { CurrentUserDocument } from "@/app/api/read/current-user/current-user.generated";';
  const MUTATION = 'import { EndGameDocument } from "./game-lifecycle.generated";';

  it.each<[string, Kind, string, string[]]>([
    ["refuses a query in an action", "action", QUERY, ["CurrentUserDocument"]],
    ["accepts a mutation in an action", "action", MUTATION, []],
    [
      "refuses a renamed import",
      "action",
      'import { readFor as r } from "@/lib/graphql/read-for";',
      ["readFor"],
    ],
    [
      "accepts the word as a variable",
      "action",
      'import { search } from "./search"; const query = "a"; search(query);',
      [],
    ],
    [
      "accepts an import of a type",
      "action",
      'import type { query } from "./search"; import { type exchange } from "./search";',
      [],
    ],
    ["refuses a mutation in a read route", "read", MUTATION, ["EndGameDocument"]],
    ["accepts a query in a read route", "read", QUERY, []],
  ])("%s", (_what, kind, source, problems) => {
    expect(problemsOf(source, kind)).toEqual(problems);
  });

  it.each<[string, string]>([
    ["a namespace import", 'import * as operations from "./feed.generated";'],
    ["an export of names", 'export { FeedGamesDocument } from "./feed.generated";'],
    ["an export of everything", 'export * from "./feed.generated";'],
    ["a dynamic import", 'async function load() { return import("./feed.generated"); }'],
  ])("refuses %s from a generated file", (_what, source) => {
    expect(problemsOf(source, "action")).toEqual(["./feed.generated"]);
    expect(problemsOf(source, "read")).toEqual(["./feed.generated"]);
  });

  it.each([
    [true, '"use server";\nexport async function save() {}'],
    [true, '// a remark\n"use server";'],
    [false, '"use client";'],
    [false, 'const words = "use server";'],
  ])("answers %s for an action file %j", (isAction, source) => {
    expect(isActionFile(source)).toBe(isAction);
  });
});
