import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    exclude: ["node_modules/**", "tests/**"],
    server: { deps: { inline: ["next-intl", "better-auth"] } },
    env: {
      SKIP_ENV_VALIDATION: "1",
      TZ: "America/New_York",
    },
  },
});
