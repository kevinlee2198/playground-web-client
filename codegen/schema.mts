import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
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
import { setImmediate } from "node:timers/promises";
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
    .filter((file) => file && !file.endsWith("/") && existsSync(file));
  for (const file of files) cpSync(file, path.join(directory, file), { recursive: true });
  symlinkSync(path.resolve("node_modules"), path.join(directory, "node_modules"));
}

async function typecheck(directory: string, interrupted: AbortSignal): Promise<void> {
  const child = spawn("npm", ["run", "typecheck"], {
    cwd: directory,
    detached: true,
    stdio: "inherit",
  });
  const stop = () => process.kill(-child.pid!, "SIGTERM");
  interrupted.addEventListener("abort", stop);
  const [code] = await once(child, "exit");
  interrupted.removeEventListener("abort", stop);
  interrupted.throwIfAborted();
  if (code !== 0) throw new Error("The type check failed");
}

function sync(ref: string): void {
  const schema = readBackendSchema(ref);
  writeFileSync(`${COPY}.tmp`, schema);
  renameSync(`${COPY}.tmp`, COPY);
}

async function check(ref: string): Promise<void> {
  const schema = readBackendSchema(ref);
  const interruption = new AbortController();
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(signal, () => interruption.abort(new Error(`Stopped by ${signal}`)));
  }
  const directory = mkdtempSync(path.join(tmpdir(), "backend-schema-"));
  try {
    copyApp(directory);
    writeFileSync(path.join(directory, COPY), schema);
    await setImmediate();
    interruption.signal.throwIfAborted();
    await typecheck(directory, interruption.signal);
  } finally {
    rmSync(directory, { recursive: true, maxRetries: 5 });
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
  else if (command === "check") await check(ref);
  else throw new Error("Usage: schema.mts sync|check [ref]");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
