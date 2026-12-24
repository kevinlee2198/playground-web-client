import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { accountMenu, signInInTheBar } from "./app-bar";
import { KEYCLOAK_STUB_PORT, KEYCLOAK_STUB_REALM } from "./keycloak-stub";
import { expect } from "./test-fixtures";

const KEYCLOAK_STUB_URL = `http://localhost:${KEYCLOAK_STUB_PORT}/`;
const REALM_URL = `${KEYCLOAK_STUB_URL}realms/${KEYCLOAK_STUB_REALM}/protocol/openid-connect`;

export const isLogout = (url: URL) => url.href.startsWith(`${REALM_URL}/logout?`);

export function logoutRequest(page: Page) {
  return page.waitForRequest((request) => isLogout(new URL(request.url())));
}

export function recordDocuments(page: Page) {
  const documents: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest()) documents.push(new URL(request.url()).pathname);
  });
  return documents;
}

export function letKeycloakAnswer(next: NextFixture) {
  // Not "continue": Next's test proxy then re-sends a POST body it has already read.
  next.onFetch((request) =>
    request.url.startsWith(KEYCLOAK_STUB_URL) ? fetch(request) : undefined,
  );
}

export async function signIn(page: Page, within: Page | Locator = page) {
  const callback = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/api/auth/callback/keycloak",
  );
  await within.getByRole("button", { name: /sign in/i }).click();
  await callback;
  await expect(accountMenu(page)).toBeVisible({ timeout: 10_000 });
}

export async function signInAs(person: string, page: Page, within: Page | Locator = page) {
  const isAuthorize = (url: URL) => url.href.startsWith(`${REALM_URL}/auth?`);
  await page.route(isAuthorize, (route) =>
    route.fallback({ url: `${route.request().url()}&person=${person}` }),
  );
  await signIn(page, within);
  await page.unroute(isAuthorize);
}

export async function pressSignOut(page: Page) {
  await accountMenu(page).click();
  await page.getByRole("menuitem", { name: "Sign Out" }).click();
}

export async function signOut(page: Page) {
  const logout = logoutRequest(page);
  const home = page.waitForResponse(
    (response) =>
      response.ok() &&
      response.request().isNavigationRequest() &&
      /^\/en\/?$/.test(new URL(response.url()).pathname),
  );
  await pressSignOut(page);
  await logout;
  await home;
  await expect(signInInTheBar(page)).toBeVisible({ timeout: 10_000 });
}
