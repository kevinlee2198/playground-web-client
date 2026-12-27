import { defineConfig, devices } from "next/experimental/testmode/playwright";
import {
  KEYCLOAK_STUB_CLIENT_ID,
  KEYCLOAK_STUB_PORT,
  KEYCLOAK_STUB_REALM,
} from "./tests/fixtures/keycloak-stub";

const keycloakStubUrl = `http://localhost:${KEYCLOAK_STUB_PORT}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  // The experimental testProxy drops connections (ECONNRESET) under heavy
  // concurrency because all workers funnel through a single Next.js dev-server
  // proxy. Capping workers avoids most flakes. Revisit once testProxy graduates
  // from experimental — unlimited workers may work fine then.
  // Ref: https://github.com/vercel/next.js/issues/82913
  workers: process.env.CI ? 1 : 4,
  reporter: "html",
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:3000",
    timezoneId: "America/New_York",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: `node --input-type=module -e "(await import('./tests/fixtures/keycloak-stub.ts')).startKeycloakStub(${KEYCLOAK_STUB_PORT})"`,
      url: `${keycloakStubUrl}/realms/${KEYCLOAK_STUB_REALM}/.well-known/openid-configuration`,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run generate && npx next dev",
      url: "http://localhost:3000/api/health",
      reuseExistingServer: !process.env.CI,
      env: {
        PLAYWRIGHT: "1",
        TZ: "UTC",
        BETTER_AUTH_SECRET: "test-secret-for-playwright-integ-tests-32chars!!",
        BETTER_AUTH_URL: "http://localhost:3000",
        KEYCLOAK_CLIENT_ID: KEYCLOAK_STUB_CLIENT_ID,
        KEYCLOAK_URL: keycloakStubUrl,
        KEYCLOAK_REALM: KEYCLOAK_STUB_REALM,
        API_SERVER_URL: "http://localhost:8080",
        NEXT_PUBLIC_API_SERVER_URL: "http://localhost:8080",
      },
    },
  ],
});
