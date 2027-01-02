// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

type Needs = "person" | "anyone";

const APP_DIR = path.resolve(import.meta.dirname, "../../src/app");

const PAGES: Record<string, Needs | { neither: string }> = {
  "[locale]/page.tsx": "anyone",
  "[locale]/[...path]/page.tsx": { neither: "is every address no other page has" },
  "[locale]/chat/page.tsx": "person",
  "[locale]/game/(plan)/page.tsx": "person",
  "[locale]/game/played/page.tsx": "person",
  "[locale]/game/[id]/page.tsx": "anyone",
  "[locale]/games/page.tsx": "person",
  "[locale]/group/[id]/page.tsx": "person",
  "[locale]/group/[id]/weekly-game/[seriesId]/page.tsx": "person",
  "[locale]/group/[id]/weekly-game/page.tsx": "person",
  "[locale]/group/new/page.tsx": "person",
  "[locale]/join/[token]/page.tsx": "anyone",
  "[locale]/league/[id]/(public)/page.tsx": "anyone",
  "[locale]/league/[id]/(public)/team/[teamId]/page.tsx": "anyone",
  "[locale]/league/[id]/schedule/page.tsx": "person",
  "[locale]/league/new/page.tsx": "person",
  "[locale]/reports/page.tsx": "anyone",
  "[locale]/reports/[id]/page.tsx": "anyone",
  "[locale]/reports/procedure/page.tsx": "anyone",
  "[locale]/search/page.tsx": "anyone",
  "[locale]/user/[username]/page.tsx": "anyone",
  "[locale]/venue/[id]/page.tsx": "anyone",
  "[locale]/settings/display/page.tsx": "person",
  "[locale]/settings/privacy/page.tsx": "person",
  "[locale]/settings/page.tsx": { neither: "leads everybody to /settings/display" },
  "[locale]/settings/blocked/page.tsx": { neither: "leads everybody to /settings/privacy" },
  "[locale]/resource/about/page.tsx": { neither: "shows nothing personal" },
  "[locale]/resource/contact/page.tsx": { neither: "shows nothing personal" },
  "[locale]/resource/frequently-asked-questions/page.tsx": { neither: "shows nothing personal" },
  "[locale]/resource/get-started/page.tsx": { neither: "shows nothing personal" },
  "[locale]/resource/rules/page.tsx": { neither: "shows nothing personal" },
};

const ASKS_FOR_ITSELF = ["currentSession", "readToken"];

function ownReturns(body: ts.Node): ts.ReturnStatement[] {
  const found: ts.ReturnStatement[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return;
    if (ts.isReturnStatement(node)) found.push(node);
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(body, visit);
  return found;
}

function isCallOf(name: string, node: ts.Expression | undefined): node is ts.CallExpression {
  return (
    node !== undefined &&
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === name
  );
}

function isPageFor(expression: ts.Expression | undefined, needs: Needs) {
  if (!isCallOf("pageFor", expression)) return false;
  const [first] = expression.arguments;
  return first !== undefined && ts.isStringLiteral(first) && first.text === needs;
}

function isDefaultExport(node: ts.Statement): node is ts.FunctionDeclaration {
  return (
    ts.isFunctionDeclaration(node) &&
    !!node.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.DefaultKeyword)
  );
}

function parse(source: string) {
  return ts.createSourceFile("page.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function returnsOf(file: ts.SourceFile) {
  const body = file.statements.find(isDefaultExport)?.body;
  return body ? ownReturns(body) : [];
}

function asksInLoading(source: string) {
  const returns = returnsOf(parse(source));
  return (
    returns.length > 0 &&
    returns.every(({ expression }) => isCallOf("loadingForPerson", expression))
  );
}

function isAbovePersonPage(loading: string) {
  const folder = loading.slice(0, -"loading.tsx".length);
  return Object.entries(PAGES).some(
    ([page, needs]) => needs === "person" && page.startsWith(folder),
  );
}

function problemsOf(source: string, needs: Needs | null): string[] {
  const file = parse(source);
  const problems: string[] = [];

  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && ASKS_FOR_ITSELF.includes(node.text)) {
      problems.push(`names ${node.text}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  if (!needs) return problems;

  const returns = returnsOf(file);
  if (returns.length === 0) problems.push("returns nothing");
  for (const { expression } of returns) {
    if (!isPageFor(expression, needs)) problems.push(`does not return pageFor("${needs}", …)`);
  }
  return problems;
}

describe("the pages of the app", () => {
  it("are all in the list, and all in the list exist", () => {
    expect(globSync("**/page.tsx", { cwd: APP_DIR }).sort()).toEqual(Object.keys(PAGES).sort());
  });

  it.each(Object.entries(PAGES))("%s asks who is there in one place", (page, needs) => {
    const source = readFileSync(path.join(APP_DIR, page), "utf8");
    expect(problemsOf(source, typeof needs === "string" ? needs : null)).toEqual([]);
  });
});

describe("the loading files of the app", () => {
  const abovePersonPages = globSync("**/loading.tsx", { cwd: APP_DIR }).filter(isAbovePersonPage);

  it("stand above a page for a person in both ways to a new game, the games, the groups, a schedule, a new league and the settings", () => {
    expect(abovePersonPages.sort()).toEqual([
      "[locale]/game/(plan)/loading.tsx",
      "[locale]/game/played/loading.tsx",
      "[locale]/games/loading.tsx",
      "[locale]/group/[id]/loading.tsx",
      "[locale]/group/[id]/weekly-game/loading.tsx",
      "[locale]/group/new/loading.tsx",
      "[locale]/league/[id]/schedule/loading.tsx",
      "[locale]/league/new/loading.tsx",
      "[locale]/settings/loading.tsx",
    ]);
  });

  it.each(abovePersonPages)("%s shows its skeleton to a person only", (loading) => {
    expect(asksInLoading(readFileSync(path.join(APP_DIR, loading), "utf8"))).toBe(true);
  });
});

describe("the check itself", () => {
  it.each([
    [true, "export default function Loading() { return loadingForPerson(<p />); }"],
    [false, "export default function Loading() { return <p />; }"],
    [
      false,
      `export default function Loading() {
        if (early) return <p />;
        return loadingForPerson(<p />);
      }`,
    ],
    [false, "export default function Loading() {}"],
  ])("answers %s for the loading file %s", (asks, source) => {
    expect(asksInLoading(source)).toBe(asks);
  });

  it("accepts a page whose own returns are all pageFor", () => {
    const source = `export default async function Page({ params }) {
      return pageFor("person", async () => {
        if (!(await params).id) return <p>None</p>;
        return <p>One</p>;
      });
    }`;
    expect(problemsOf(source, "person")).toEqual([]);
  });

  it.each([
    [
      "an early return",
      `export default async function Page() {
        if (closed) return <p>Closed</p>;
        return pageFor("person", async () => <p>Open</p>);
      }`,
      ['does not return pageFor("person", …)'],
    ],
    [
      "the other word",
      'export default function Page() { return pageFor("anyone", async () => <p />); }',
      ['does not return pageFor("person", …)'],
    ],
    [
      "no pageFor",
      "export default function Page() { return <p>Hello</p>; }",
      ['does not return pageFor("person", …)'],
    ],
    ["no return", "export default function Page() {}", ["returns nothing"]],
    [
      "no default function",
      'export function Page() { return pageFor("person", async () => <p />); }',
      ["returns nothing"],
    ],
    [
      "a question of its own",
      `export default function Page() {
        return pageFor("person", async () => <p>{(await currentSession()).user.name}</p>);
      }`,
      ["names currentSession"],
    ],
    [
      "a token of its own",
      'export default function Page() { return pageFor("person", async () => readToken()); }',
      ["names readToken"],
    ],
  ])("refuses %s", (_what, source, problems) => {
    expect(problemsOf(source, "person")).toEqual(problems);
  });

  it("refuses a question of its own in a page without a person too", () => {
    expect(problemsOf("export async function generateMetadata() { await readToken(); }", null)).toEqual([
      "names readToken",
    ]);
  });
});
