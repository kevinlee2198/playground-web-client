// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC_DIR = path.resolve(import.meta.dirname, "../../src");

it("only the layout has a main landmark, so that no page or loading state adds a second one", () => {
  const withMain = globSync("**/*.tsx", { cwd: SRC_DIR }).filter((file) =>
    /<main\b|["'`]main["'`]/.test(readFileSync(path.join(SRC_DIR, file), "utf8")),
  );

  expect(withMain).toEqual(["app/[locale]/layout.tsx"]);
});
