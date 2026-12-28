import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig, devices } from "@playwright/test";

Object.assign(process.env, parseEnv(readFileSync("e2e/stack.env", "utf8")));
const appUrl = process.env.BETTER_AUTH_URL;

export default defineConfig({
  testDir: "./e2e/journeys",
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  globalTimeout: process.env.CI ? 24 * 60_000 : 0,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: true,
  forbidOnly: !!process.env.CI,
  reporter: "html",
  use: {
    baseURL: appUrl,
    actionTimeout: 10_000,
    timezoneId: "America/Los_Angeles",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, grep: /@engines/ },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, grep: /@engines/ },
  ],
  webServer: {
    command: "node .next/standalone/server.js",
    url: `${appUrl}/api/health`,
    reuseExistingServer: false,
  },
});
