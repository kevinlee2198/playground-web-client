import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildSchema } from "graphql";

const COPY = "schema.graphqls";
const SOURCE_DIR = "src/main/resources/graphql";
const BACKEND = process.env.BACKEND_PATH ?? "../playground-backend";

function gitIn(directory: string, ...args: string[]): string {
  return execFileSync("git", ["-C", directory, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function git(...args: string[]): string {
  return gitIn(BACKEND, ...args);
}

function readBackendSchema(ref: string): string {
  git("fetch", "origin");
  const commit = git("rev-parse", "--verify", `${ref}^{commit}`).trim();
  const sdl = git("ls-tree", "-r", "--name-only", commit, "--", SOURCE_DIR)
    .split("\n")
    .filter((file) => file.endsWith(".graphqls"))
    .map((file) => git("show", `${commit}:${file}`))
    .join("\n");
  buildSchema(sdl);
  return `# From the backend at ${commit}\n${sdl}`;
}

function withoutCommit(schema: string): string {
  return schema.slice(schema.indexOf("\n"));
}

function copyApp(directory: string): void {
  const files = gitIn(".", "ls-files", "-z", "--cached", "--others", "--exclude-standard")
    .split("\0")
    .filter((file) => file && existsSync(file));
  for (const file of files) cpSync(file, path.join(directory, file), { recursive: true });
  symlinkSync(path.resolve("node_modules"), path.join(directory, "node_modules"));
}

function sync(ref: string): void {
  const schema = readBackendSchema(ref);
  writeFileSync(`${COPY}.tmp`, schema);
  renameSync(`${COPY}.tmp`, COPY);
}

function check(ref: string): void {
  const schema = readBackendSchema(ref);
  const directory = mkdtempSync(path.join(tmpdir(), "backend-schema-"));
  process.on("SIGINT", () => {});
  try {
    copyApp(directory);
    writeFileSync(path.join(directory, COPY), schema);
    execFileSync("npm", ["run", "typecheck"], { cwd: directory, stdio: "inherit" });
  } finally {
    rmSync(directory, { recursive: true });
  }
  if (withoutCommit(schema) !== withoutCommit(readFileSync(COPY, "utf8"))) {
    console.warn(
      `The app fits the backend at ${ref}, but ${COPY} differs from it. Run npm run schema:sync.`,
    );
  }
}

const [command, ref = "origin/main"] = process.argv.slice(2);
try {
  if (command === "sync") sync(ref);
  else if (command === "check") check(ref);
  else throw new Error("Usage: schema.mts sync|check [ref]");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
