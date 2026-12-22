// @vitest-environment node
import { STAT_CATEGORIES } from "@/lib/stats/categories";
import { columnLabel } from "@/lib/stats/definition";
import path from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import messages from "../../messages/en.json";

type MessageTree = { [key: string]: string | MessageTree };

const ROOT = path.resolve(import.meta.dirname, "../..");
const SOURCE_DIR = path.join(ROOT, "src");
const MESSAGES_FILE = path.join(ROOT, "messages/en.json");
const MESSAGES_DECLARATION = path.join(ROOT, "messages/en.d.json.ts");

const PROBE = "__probe__";
const TRANSLATOR_METHODS = new Set(["rich", "markup", "raw", "has"]);
const STAT_TEXT_CALLS = [
  "labelOf(column.id)",
  "nameOf(column.id)",
  "nameOf(target.id)",
].map((call) => `src/components/game/stats-grid/stats-grid.tsx: ${call}`);

function withProbes(tree: MessageTree): MessageTree {
  const entries = Object.entries(tree).map(([key, value]) => [
    key,
    typeof value === "string" ? value : withProbes(value),
  ]);
  return { ...Object.fromEntries(entries), [PROBE]: { [PROBE]: PROBE } };
}

function messageKeys(tree: MessageTree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? prefix + key
      : messageKeys(value, `${prefix}${key}.`),
  );
}

function createProgramWithProbes(): ts.Program {
  const { config } = ts.readConfigFile(
    path.join(ROOT, "tsconfig.json"),
    ts.sys.readFile,
  );
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT);
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile } = host;
  const probedMessages = JSON.stringify(withProbes(messages));

  host.fileExists = (file) =>
    file !== MESSAGES_DECLARATION && fileExists(file);
  host.readFile = (file) =>
    file === MESSAGES_FILE ? probedMessages : readFile(file);

  return ts.createProgram(
    ts.sys.readDirectory(SOURCE_DIR, [".ts", ".tsx"]),
    options,
    host,
  );
}

function stringLiterals(type: ts.Type): string[] | null {
  const members = type.isUnion() ? type.types : [type];
  if (!members.every((member) => member.isStringLiteral())) return null;

  const values = members.map((member) => member.value);
  return values.some((value) => value.includes(PROBE)) ? null : values;
}

function namespacePrefixes(translator: ts.Type): string[] | null {
  const namespace = translator.aliasTypeArguments?.at(-1);
  if (!namespace || namespace.flags & ts.TypeFlags.Never) return [""];
  return stringLiterals(namespace)?.map((name) => `${name}.`) ?? null;
}

function readTranslatorCalls(): { used: Set<string>; unreadable: string[] } {
  const program = createProgramWithProbes();
  const checker = program.getTypeChecker();
  const used = new Set<string>();
  const unreadable: string[] = [];

  function visit(node: ts.Node): void {
    ts.forEachChild(node, visit);
    if (!ts.isCallExpression(node)) return;

    const callee = node.expression;
    const translator = checker.getTypeAtLocation(
      ts.isPropertyAccessExpression(callee) &&
        TRANSLATOR_METHODS.has(callee.name.text)
        ? callee.expression
        : callee,
    );
    if (translator.aliasSymbol?.name !== "Translator") return;

    const prefixes = namespacePrefixes(translator);
    const keys = stringLiterals(checker.getTypeAtLocation(node.arguments[0]));
    if (!prefixes || !keys) {
      const file = path.relative(ROOT, node.getSourceFile().fileName);
      unreadable.push(`${file}: ${node.getText()}`);
      return;
    }
    for (const prefix of prefixes) {
      for (const key of keys) used.add(prefix + key);
    }
  }

  for (const file of program.getSourceFiles()) {
    if (file.fileName.startsWith(`${SOURCE_DIR}/`)) visit(file);
  }
  return { used, unreadable };
}

function statTextKeys(): string[] {
  return Object.values(STAT_CATEGORIES).flatMap(({ definition: { namespace, columns } }) =>
    columns.flatMap((column) => {
      const label = columnLabel(column);
      const halves = column.kind === "madeAttempted" ? [column.made, column.attempted] : [];
      return [
        `game.stats.${namespace}.${label}`,
        ...[label, ...halves].map((name) => `game.stats.names.${namespace}.${name}`),
      ];
    }),
  );
}

it("has no message that the app cannot show", { timeout: 60_000 }, () => {
  const { used, unreadable } = readTranslatorCalls();
  expect(
    unreadable,
    "the types of the namespace and the key must list their values, not be string or taken from Messages",
  ).toEqual(STAT_TEXT_CALLS);

  for (const key of statTextKeys()) used.add(key);
  expect(
    messageKeys(messages).filter((key) => !used.has(key)),
    "messages/en.json has keys no code uses",
  ).toEqual([]);
});
