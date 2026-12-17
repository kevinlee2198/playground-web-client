import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    exclude: ["node_modules/**", "tests/**"],
    server: { deps: { inline: ["next-intl", "better-auth"] } },
    // Node 26's own localStorage global (undefined without --localstorage-file)
    // shadows jsdom's; turn it off so tests get jsdom's Storage.
    execArgv: ["--no-experimental-webstorage"],
    env: {
      SKIP_ENV_VALIDATION: "1",
      TZ: "America/New_York",
    },
  },
});
