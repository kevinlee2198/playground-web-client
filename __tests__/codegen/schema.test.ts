// @vitest-environment node
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SCRIPT = path.resolve("codegen/schema.mts");
const SCHEMA_DIR = "src/main/resources/graphql";

let root: string;
let backend: string;
let client: string;

function git(cwd: string, ...args: string[]) {
  return execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@example.test", ...args],
    { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
}

function writeSchema(name: string, sdl: string) {
  writeFileSync(path.join(backend, SCHEMA_DIR, name), sdl);
}

function commit() {
  git(backend, "add", ".");
  git(backend, "commit", "-m", "schema");
  return git(backend, "rev-parse", "HEAD");
}

function commitToMain() {
  const pushed = commit();
  git(backend, "push", "origin", "main");
  return pushed;
}

const runOptions = () => ({
  cwd: client,
  env: { ...process.env, BACKEND_PATH: backend, TMPDIR: path.join(root, "tmp") },
});

function run(...args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    ...runOptions(),
    encoding: "utf8",
  });
}

const sync = (...args: string[]) => run("sync", ...args);

const copy = () => readFileSync(path.join(client, "schema.graphqls"), "utf8");

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "schema-test-"));
  backend = path.join(root, "backend");
  client = path.join(root, "client");
  mkdirSync(client);
  mkdirSync(path.join(root, "tmp"));
  writeFileSync(path.join(client, "schema.graphqls"), "old copy");
  git(root, "init", "--bare", "-b", "main", "origin");
  git(root, "clone", "origin", "backend");
  git(backend, "checkout", "-B", "main");
  mkdirSync(path.join(backend, SCHEMA_DIR), { recursive: true });
  writeSchema("a.graphqls", "type Query { game: Game }");
  writeSchema("b.graphqls", "type Game { id: ID! }\n");
});

afterEach(() => rmSync(root, { recursive: true }));

it("joins the committed files of origin/main and names the commit, whatever the folder holds", () => {
  const pushed = commitToMain();
  writeSchema("b.graphqls", "unfinished work");

  expect(sync().status).toBe(0);
  expect(copy()).toBe(
    `# From the backend at ${pushed}\ntype Query { game: Game }\ntype Game { id: ID! }\n`,
  );
});

it("reads another revision when one is named", () => {
  commitToMain();
  git(backend, "checkout", "-b", "feature");
  writeSchema("b.graphqls", "type Game { id: ID! score: Int }\n");
  const feature = commit();

  expect(sync("feature").status).toBe(0);
  expect(copy()).toContain(feature);
  expect(copy()).toContain("score: Int");
});

it("stops and leaves the copy alone when the fetch fails", () => {
  commitToMain();
  rmSync(path.join(root, "origin"), { recursive: true });

  expect(sync().status).toBe(1);
  expect(copy()).toBe("old copy");
});

it("leaves the copy alone when the revision has no valid schema", () => {
  writeSchema("b.graphqls", "type Game {");
  commitToMain();

  expect(sync().status).toBe(1);
  expect(copy()).toBe("old copy");
  expect(readdirSync(client)).toEqual(["schema.graphqls"]);
});

describe("check", () => {
  const seen = () => path.join(root, "seen.graphqls");
  const temporaryFolders = () =>
    readdirSync(path.join(root, "tmp")).filter((name) => name.startsWith("backend-schema-"));

  function writeTypecheck(ending: string) {
    const steps = [
      "fs.writeFileSync('app.generated.ts', 'other schema')",
      `fs.copyFileSync('schema.graphqls', ${JSON.stringify(seen())})`,
      ending,
    ];
    writeFileSync(
      path.join(client, "typecheck.cjs"),
      `const fs = require("node:fs");\n${steps.join(";\n")};\n`,
    );
    git(client, "add", ".");
  }

  beforeEach(() => {
    commitToMain();
    mkdirSync(path.join(client, "node_modules"));
    writeFileSync(path.join(client, "node_modules", "kept"), "");
    writeFileSync(path.join(client, "app.generated.ts"), "own schema");
    writeFileSync(path.join(client, ".gitignore"), "node_modules\n*.generated.ts\n");
    writeFileSync(
      path.join(client, "package.json"),
      JSON.stringify({ scripts: { typecheck: "node typecheck.cjs" } }),
    );
    git(client, "init");
  });

  function expectClientUntouched() {
    expect(readFileSync(path.join(client, "app.generated.ts"), "utf8")).toBe("own schema");
    expect(copy()).toBe("old copy");
    expect(existsSync(path.join(client, "node_modules", "kept"))).toBe(true);
    expect(temporaryFolders()).toEqual([]);
  }

  it("type-checks a copy of the app against the backend's schema and leaves the app alone", () => {
    writeTypecheck("process.exit(0)");

    const { status, stderr } = run("check");

    expect(status).toBe(0);
    expect(stderr).toContain("schema.graphqls differs");
    expect(readFileSync(seen(), "utf8")).toContain("type Game { id: ID! }");
    expectClientUntouched();
  });

  it("fails when the app does not fit", () => {
    writeTypecheck("process.exit(2)");

    expect(run("check").status).toBe(1);
    expectClientUntouched();
  });

  it("copies the app as it stands, without ignored files and nested repositories", () => {
    const copied = path.join(root, "copied.json");
    writeTypecheck(
      `fs.writeFileSync(${JSON.stringify(copied)}, JSON.stringify(fs.readdirSync(".", { recursive: true })))`,
    );
    mkdirSync(path.join(client, "src/feed"), { recursive: true });
    writeFileSync(path.join(client, "src/feed/feed.graphql"), "query Feed { game { id } }");
    writeFileSync(path.join(client, "src/feed/feed.tsx"), "export {};");
    writeFileSync(path.join(client, "feed.generated.ts"), "own types");
    git(client, "clone", backend, ".backend");

    expect(run("check").status).toBe(0);
    const files: string[] = JSON.parse(readFileSync(copied, "utf8"));
    expect(files).toEqual(
      expect.arrayContaining(["typecheck.cjs", "src/feed/feed.graphql", "src/feed/feed.tsx"]),
    );
    expect(files).not.toContain("feed.generated.ts");
    expect(files).not.toContain(".backend");
  });

  it("stops without type-checking when it is interrupted while the app is copied", () => {
    writeTypecheck("process.exit(0)");
    const bin = path.join(root, "bin");
    const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
    mkdirSync(bin);
    writeFileSync(
      path.join(bin, "git"),
      `#!/bin/sh\ncase "$*" in *ls-files*) kill -INT $PPID ;; esac\nexec ${realGit} "$@"\n`,
      { mode: 0o755 },
    );
    const { cwd, env } = runOptions();

    const { status } = spawnSync(process.execPath, [SCRIPT, "check"], {
      cwd,
      env: { ...env, PATH: `${bin}:${process.env.PATH}` },
    });

    expect(status).toBe(1);
    expect(existsSync(seen())).toBe(false);
    expectClientUntouched();
  });

  it.each(["SIGINT", "SIGTERM", "SIGHUP"] as const)("leaves nothing behind on %s", async (signal) => {
    writeTypecheck("setTimeout(() => {}, 60_000)");
    const child = spawn(process.execPath, [SCRIPT, "check"], {
      ...runOptions(),
      stdio: "ignore",
    });
    const exited = new Promise((resolve) => child.on("exit", resolve));
    await vi.waitFor(() => expect(existsSync(seen())).toBe(true), { timeout: 10_000 });

    child.kill(signal);

    expect(await exited).toBe(1);
    expectClientUntouched();
  });
});
