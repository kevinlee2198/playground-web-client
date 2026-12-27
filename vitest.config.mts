import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: { "server-only": "next/dist/compiled/server-only/empty" },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    exclude: ["node_modules/**", "tests/**", "e2e/**"],
    server: { deps: { inline: ["next-intl", "better-auth"] } },
    env: {
      SKIP_ENV_VALIDATION: "1",
      TZ: "America/New_York",
    },
  },
});
