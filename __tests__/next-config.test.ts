// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { getRewrittenUrl, unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { expect, it } from "vitest";
import nextConfig from "../next.config";

const APP_URL = "http://localhost:3000";

async function answeredBy(path: string) {
  const response = await unstable_getResponseFromNextConfig({ url: `${APP_URL}${path}`, nextConfig });
  return getRewrittenUrl(response)?.replace(APP_URL, "") ?? path;
}

it.each([
  "/en",
  "/en/user/jane.doe",
  "/api/auth/callback/keycloak",
  "/api/auth/reset%20password",
  "/[locale]",
  "/[locale]/game/[id]",
])("%s goes to its own route", async (path) => {
  expect(await answeredBy(path)).toBe(path);
});

it("no other site learns the whole address of a page", async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: `${APP_URL}/en/game/1`,
    nextConfig,
  });

  expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
});

it("the address of an invite link goes to nobody, not even to the app itself", async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: `${APP_URL}/en/join/made-up-link-token`,
    nextConfig,
  });

  expect(response.headers.get("Referrer-Policy")).toBe("strict-origin");
});

it.each([
  ["/foo.bar", "/en/not-found"],
  ["/foo.bar/game/1", "/en/not-found"],
  ["/english/a.b", "/en/not-found"],
  ["/apis/a.b", "/en/not-found"],
  ["/_next/100%", "/en/not-found"],
  ["/foo.%ff", "/en/not-found"],
  ["/api/100%", "/api/not-found"],
  ["/api/auth/%ff", "/api/not-found"],
])("%s is not found", async (path, answer) => {
  expect(await answeredBy(path)).toBe(answer);
});
