import { existsSync, globSync, rmSync } from "node:fs";

const SHARED = new Set([
  "src/graphql/enums.generated.ts",
  "src/graphql/inputs.generated.ts",
]);

for (const file of globSync("{src,e2e}/**/*.generated.ts")) {
  const source = file.replace(/\.generated\.ts$/, ".graphql");
  if (!SHARED.has(file) && !existsSync(source)) rmSync(file);
}
