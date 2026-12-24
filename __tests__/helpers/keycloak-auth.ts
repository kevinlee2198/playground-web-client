import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { vi } from "vitest";
import {
  KEYCLOAK_STUB_CLIENT_ID,
  KEYCLOAK_STUB_PROFILE,
  KEYCLOAK_STUB_REALM,
  type KeycloakStub,
} from "../../tests/fixtures/keycloak-stub";

export const APP_URL = "http://localhost:3000";
export const MINUTE = 60 * 1000;

export function answerWith(status: number, body: string) {
  return (res: ServerResponse) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  };
}

export const REFRESH_OUTAGES: [string, NonNullable<KeycloakStub["failRefresh"]>][] = [
  ["HTTP 503", answerWith(503, '{"error":"unavailable"}')],
  ["HTTP 503 that names invalid_grant", answerWith(503, '{"error":"invalid_grant"}')],
  ["HTTP 429", answerWith(429, '{"error":"slow_down"}')],
  ["HTTP 400 for another reason", answerWith(400, '{"error":"invalid_client"}')],
  ["a network failure", (res) => res.destroy()],
  ["an answer that is not JSON", answerWith(200, "<html>")],
  ["an answer without a token", answerWith(200, "{}")],
];

export function travel(ms: number) {
  vi.setSystemTime(Date.now() + ms);
}

export function breakCrypto(operation: "encrypt" | "importKey") {
  return vi.spyOn(crypto.subtle, operation).mockRejectedValue(new Error("The operation failed"));
}

export function spoilSignature(isAffected: (text: string) => boolean) {
  const sign = crypto.subtle.sign.bind(crypto.subtle);
  return vi.spyOn(crypto.subtle, "sign").mockImplementation(async (algorithm, key, data) => {
    if (isAffected(new TextDecoder().decode(data))) throw new Error("The operation failed");
    return sign(algorithm, key, data);
  });
}

export async function loadAuth(keycloak: KeycloakStub, appUrl = APP_URL) {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-vitest-auth-tests-32-chars!!");
  vi.stubEnv("BETTER_AUTH_URL", appUrl);
  vi.stubEnv("KEYCLOAK_CLIENT_ID", KEYCLOAK_STUB_CLIENT_ID);
  vi.stubEnv("KEYCLOAK_URL", keycloak.url);
  vi.stubEnv("KEYCLOAK_REALM", KEYCLOAK_STUB_REALM);
  vi.stubEnv("API_SERVER_URL", "http://backend.test");
  vi.resetModules();
  const authModule = await import("@/lib/auth");
  const context = await authModule.auth.$context;
  context.skipOriginCheck = false;
  return authModule;
}

export type AuthModule = Awaited<ReturnType<typeof loadAuth>>;

const ENDED_SESSIONS = Symbol.for("playground.ended-sessions");
const SHARED_RENEWALS = Symbol.for("playground.shared-token-renewals");

const processMemory = globalThis as {
  [ENDED_SESSIONS]?: Set<string>;
  [SHARED_RENEWALS]?: { kept: Map<string, { tokens: object }> };
};

export function endedSessions() {
  return [...(processMemory[ENDED_SESSIONS] ?? [])];
}

export function keptRenewals() {
  return [...(processMemory[SHARED_RENEWALS]?.kept.values() ?? [])];
}

export function startNewProcess(keycloak: KeycloakStub) {
  delete processMemory[ENDED_SESSIONS];
  delete processMemory[SHARED_RENEWALS];
  return loadAuth(keycloak);
}

export function createCookieJar() {
  const cookies = new Map<string, { value: string; expiresAt: number }>();
  const live = () =>
    [...cookies].filter(([, cookie]) => cookie.expiresAt > Date.now());

  return {
    absorb(headers: Headers) {
      for (const line of headers.getSetCookie()) {
        const [pair, ...attributes] = line.split(";").map((part) => part.trim());
        const separator = pair.indexOf("=");
        const name = pair.slice(0, separator);
        const maxAge = attributes
          .find((attribute) => attribute.toLowerCase().startsWith("max-age="))
          ?.split("=")[1];
        const expiresAt =
          maxAge === undefined ? Infinity : Date.now() + Number(maxAge) * 1000;
        cookies.set(name, { value: pair.slice(separator + 1), expiresAt });
      }
    },
    names: () => live().map(([name]) => name).sort(),
    headers: (init?: HeadersInit) => {
      const headers = new Headers(init);
      headers.set("cookie", live().map(([name, { value }]) => `${name}=${value}`).join("; "));
      return headers;
    },
  };
}

export type CookieJar = ReturnType<typeof createCookieJar>;

export async function startSignIn(auth: AuthModule["auth"], jar: CookieJar, appUrl = APP_URL) {
  const start = await auth.handler(
    new Request(`${appUrl}/api/auth/sign-in/social`, {
      method: "POST",
      headers: jar.headers({ "content-type": "application/json", origin: appUrl }),
      body: JSON.stringify({ provider: "keycloak", callbackURL: `${appUrl}/en` }),
    }),
  );
  jar.absorb(start.headers);
  const { url } = (await start.json()) as { url: string };
  return url;
}

export async function finishSignIn(auth: AuthModule["auth"], jar: CookieJar, url: string) {
  const authorize = await fetch(url, { redirect: "manual" });
  const callback = await auth.handler(
    new Request(authorize.headers.get("location") ?? "", { headers: jar.headers() }),
  );
  jar.absorb(callback.headers);
  return callback;
}

export async function signIn(auth: AuthModule["auth"], jar: CookieJar, appUrl = APP_URL) {
  const url = await startSignIn(auth, jar, appUrl);
  const callback = await finishSignIn(auth, jar, url);
  return { authorizeUrl: new URL(url), callback };
}

export async function createSignedInJar(auth: AuthModule["auth"]) {
  const jar = createCookieJar();
  await signIn(auth, jar);
  return jar;
}

export async function signOut(auth: AuthModule["auth"], jar: CookieJar, appUrl = APP_URL) {
  const response = await auth.handler(
    new Request(`${appUrl}/api/auth/sign-out`, {
      method: "POST",
      headers: jar.headers({ "content-type": "application/json", origin: appUrl }),
      body: "{}",
    }),
  );
  jar.absorb(response.headers);
  return response;
}

export function getKeycloakTokens({ auth, withinKeycloakTimeout }: AuthModule, headers: Headers) {
  return withinKeycloakTimeout(
    auth.api.getAccessToken({
      headers,
      body: { useAccountCookie: true },
      // genericOAuth retries a discovery that failed at start-up only for requests that name the provider.
      query: { provider: "keycloak" },
    }),
  );
}

export function readSessionOverHttp(auth: AuthModule["auth"], headers: Headers) {
  return auth.handler(new Request(`${APP_URL}/api/auth/get-session`, { headers }));
}

export function setCookie(jar: CookieJar, name: string, value: string) {
  jar.absorb(new Headers({ "set-cookie": `better-auth.${name}=${value}` }));
}

export function dropCookie(jar: CookieJar, name: string) {
  setCookie(jar, name, "; Max-Age=0");
}

export function cookieValue(jar: CookieJar, name: string) {
  const pairs = (jar.headers().get("cookie") ?? "").split("; ");
  const prefix = `better-auth.${name}=`;
  return pairs.find((pair) => pair.startsWith(prefix))?.slice(prefix.length) ?? "";
}

function signedText(jar: CookieJar, name: string) {
  const value = decodeURIComponent(cookieValue(jar, name));
  return value.slice(0, Math.max(value.lastIndexOf("."), 0));
}

export function endsIn(jar: CookieJar) {
  return signedText(jar, "ended_sessions").split(",").filter(Boolean);
}

export function hasEnds(jar: CookieJar, keys: readonly string[]) {
  return endsIn(jar).join() === keys.join();
}

export function sessionKeyOf(jar: CookieJar) {
  return createHash("sha256").update(signedText(jar, "session_token")).digest("base64url");
}

export async function signInAsSecondPerson(
  auth: AuthModule["auth"],
  keycloak: KeycloakStub,
  jar: CookieJar,
) {
  keycloak.profile = { sub: "second-person", name: "Second Person", email: "second@example.com" };
  await signIn(auth, jar);
}

export function accountCookieIn(headers: Headers) {
  return headers.get("cookie")?.match(/better-auth\.account_data=[^;]*/)?.[0] ?? "";
}

export async function mixTwoPeople({ auth }: AuthModule, keycloak: KeycloakStub) {
  const first = await createSignedInJar(auth);
  const jar = createCookieJar();
  await signInAsSecondPerson(auth, keycloak, jar);
  jar.absorb(new Headers({ "set-cookie": accountCookieIn(first.headers()) }));
  return jar;
}

export function dropAccountCookie(jar: CookieJar) {
  dropCookie(jar, "account_data");
}

export function resetKeycloak(keycloak: KeycloakStub) {
  keycloak.available = true;
  keycloak.refuseRefresh = false;
  keycloak.singleUseRefresh = false;
  keycloak.keepsRefreshToken = false;
  keycloak.failRefresh = null;
  keycloak.tokenDelay = 0;
  keycloak.tokenPadding = 0;
  keycloak.profile = { ...KEYCLOAK_STUB_PROFILE };
}

export async function runPastKeycloakTimeout<T>(keycloak: KeycloakStub, work: Promise<T>) {
  const previousRequest = keycloak.lastTokenRequest;
  let settled = false;
  work.then(
    () => (settled = true),
    () => (settled = true),
  );
  while (!settled && keycloak.lastTokenRequest === previousRequest) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  while (!settled) await vi.advanceTimersByTimeAsync(100);
  return work;
}
