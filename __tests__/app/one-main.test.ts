// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC_DIR = path.resolve(import.meta.dirname, "../../src");

const OUTSIDE_THE_LAYOUT = ["app/global-error.tsx", "app/not-found.tsx"];

it("the layout has the one main landmark of every page inside it, and each page outside it has one of its own", () => {
  const mains = globSync("**/*.tsx", { cwd: SRC_DIR }).flatMap((file) =>
    Array.from(
      readFileSync(path.join(SRC_DIR, file), "utf8").matchAll(/<main\b|["'`]main["'`]/g),
      () => file,
    ),
  );

  expect(mains.toSorted()).toEqual(["app/[locale]/layout.tsx", ...OUTSIDE_THE_LAYOUT]);
});
