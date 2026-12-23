// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { routing } from "@/i18n/routing";
import { startKeycloakStub, type KeycloakStub } from "../tests/fixtures/keycloak-stub";
import {
  APP_URL,
  breakCrypto,
  createCookieJar,
  createSignedInJar,
  dropAccountCookie,
  loadAuth,
  MINUTE,
  mixTwoPeople,
  REFRESH_OUTAGES,
  resetKeycloak,
  signIn,
  travel,
  type AuthModule,
  type CookieJar,
} from "./helpers/keycloak-auth";
import { runServerAction } from "./helpers/next-request";

let keycloak: KeycloakStub;
let authModule: AuthModule;
let proxy: (request: NextRequest) => Promise<Response>;
let config: typeof import("@/proxy").config;

async function followLink(jar: CookieJar, path: string) {
  const response = await proxy(
    new NextRequest(`${APP_URL}${path}`, {
      headers: jar.headers({ RSC: "1", "Next-Url": path }),
    }),
  );
  jar.absorb(response.headers);
  return response;
}

async function visit(jar: CookieJar, dest: "document" | "empty", path = "/en/games") {
  const headers = jar.headers({ "sec-fetch-dest": dest });
  headers.set("cookie", `${headers.get("cookie")}; NEXT_LOCALE=en`);
  const response = await proxy(new NextRequest(`${APP_URL}${path}`, { headers }));
  jar.absorb(response.headers);
  return response;
}

const isAuthCookie = (name: string) => name.startsWith("better-auth.");

function setCookieNames(response: Response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split("=")[0]);
}

function deletedCookieNames(response: Response) {
  return response.headers
    .getSetCookie()
    .filter((cookie) => /max-age=0(;|$)/i.test(cookie))
    .map((cookie) => cookie.split("=")[0]);
}

function renderHeaders(response: Response) {
  return new Headers({ cookie: response.headers.get("x-middleware-request-cookie") ?? "" });
}

function renderCookieNames(response: Response) {
  return (response.headers.get("x-middleware-request-cookie") ?? "")
    .split(";")
    .map((pair) => pair.split("=")[0].trim())
    .filter(Boolean);
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
  ({ default: proxy, config } = await import("@/proxy"));
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.stubEnv("BETTER_AUTH_URL", APP_URL);
  resetKeycloak(keycloak);
  (await authModule.auth.$context).rateLimit.enabled = false;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("proxy", () => {
  it("keeps someone who only follows links signed in for more than an hour", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    for (let minute = 10; minute <= 80; minute += 10) {
      travel(10 * MINUTE);
      await followLink(jar, minute % 20 ? "/en/games" : "/en/feed");
    }

    const session = await authModule.auth.api.getSession({ headers: jar.headers() });
    expect(session?.user.email).toBe("testuser@example.com");
    expect(jar.names()).toEqual(
      expect.arrayContaining([
        "better-auth.account_data",
        "better-auth.session_data",
        "better-auth.session_token",
      ]),
    );
  });

  it("refreshes expired Keycloak tokens and hands them to the page it renders", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    const refreshesBefore = keycloak.refreshes;

    travel(6 * MINUTE);
    const response = await followLink(jar, "/en/games");
    expect(keycloak.refreshes).toBe(refreshesBefore + 1);
    expect(setCookieNames(response)).toContain("better-auth.account_data");

    const rendered = await authModule.getKeycloakTokens(renderHeaders(response));
    const stored = await authModule.getKeycloakTokens(jar.headers());
    expect(keycloak.refreshes).toBe(refreshesBefore + 1);
    expect(rendered.accessToken).toBe(`stub-access-${keycloak.issued}`);
    expect(stored.accessToken).toBe(`stub-access-${keycloak.issued}`);
  });

  it("replaces a chunked account cookie with a smaller one and removes the old chunks", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    keycloak.tokenPadding = 6000;
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    const chunks = jar.names().filter((name) => name.startsWith("better-auth.account_data."));
    expect(chunks.length).toBeGreaterThan(1);

    keycloak.tokenPadding = 0;
    travel(6 * MINUTE);
    const response = await followLink(jar, "/en/games");

    expect(deletedCookieNames(response)).toEqual(expect.arrayContaining(chunks));
    expect(jar.names()).toContain("better-auth.account_data");
    expect(jar.names().filter((name) => chunks.includes(name))).toEqual([]);
    expect(renderCookieNames(response).filter((name) => chunks.includes(name))).toEqual([]);
    const rendered = await authModule.getKeycloakTokens(renderHeaders(response));
    expect(rendered.accessToken).toBe(`stub-access-${keycloak.issued}`);
  });

  it("keeps next-intl's locale cookie and request header next to the renewed cookies", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    travel(10 * MINUTE);
    const headers = jar.headers({ RSC: "1" });
    headers.set("cookie", `${headers.get("cookie")}; NEXT_LOCALE=fr`);
    const response = await proxy(new NextRequest(`${APP_URL}/en/games`, { headers }));

    expect(setCookieNames(response)).toEqual(
      expect.arrayContaining(["NEXT_LOCALE", "better-auth.session_data"]),
    );
    expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe("en");
  });

  it("still renders the page within seconds and renews the session when Keycloak does not answer", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    vi.useFakeTimers({ toFake: ["Date"] });
    keycloak.tokenDelay = 60 * 1000;

    travel(10 * MINUTE);
    const started = performance.now();
    const response = await followLink(jar, "/en/games");

    expect(performance.now() - started).toBeLessThan(8000);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(setCookieNames(response)).toContain("better-auth.session_data");
  }, 15_000);

  it.each(REFRESH_OUTAGES)(
    "renders the page and keeps the session and its tokens when the refresh ends in %s",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = createCookieJar();
      await signIn(authModule.auth, jar);
      keycloak.failRefresh = failRefresh;

      travel(10 * MINUTE);
      const response = await followLink(jar, "/en/games");

      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(setCookieNames(response)).toContain("better-auth.session_data");
      expect(deletedCookieNames(response)).toEqual([]);
      await expect(authModule.getKeycloakTokens(renderHeaders(response))).rejects.toMatchObject({
        body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
      });

      keycloak.failRefresh = null;
      await followLink(jar, "/en/games");
      const tokens = await authModule.getKeycloakTokens(jar.headers());
      expect(tokens.accessToken).toBe(`stub-access-${keycloak.issued}`);
    },
  );

  it("keeps renewing cookies when there are more page requests than the auth rate limit allows", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    travel(10 * MINUTE);
    (await authModule.auth.$context).rateLimit.enabled = true;
    const refreshesBefore = keycloak.refreshes;

    const renewed = [];
    for (let page = 0; page < 110; page++) {
      const response = await proxy(
        new NextRequest(`${APP_URL}/en/games`, { headers: jar.headers({ RSC: "1" }) }),
      );
      renewed.push(
        ["better-auth.session_data", "better-auth.account_data"].every((name) =>
          setCookieNames(response).includes(name),
        ),
      );
    }

    expect(renewed.every(Boolean)).toBe(true);
    expect(keycloak.refreshes - refreshesBefore).toBe(1);
    const ownSessionCheck = await authModule.auth.handler(
      new Request(`${APP_URL}/api/auth/get-session`, { headers: jar.headers() }),
    );
    expect(ownSessionCheck.status).toBe(200);
  }, 15_000);

  it("refreshes tokens again once Keycloak is back after being down while the server started", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    keycloak.available = false;
    authModule = await loadAuth(keycloak);
    proxy = (await import("@/proxy")).default;
    keycloak.available = true;
    const refreshesBefore = keycloak.refreshes;

    travel(6 * MINUTE);
    await followLink(jar, "/en/games");

    expect(keycloak.refreshes).toBe(refreshesBefore + 1);
  });

  it("does not bring back a session that ended after an hour without activity", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    travel(61 * MINUTE);
    const response = await followLink(jar, "/en/games");

    expect(await authModule.auth.api.getSession({ headers: jar.headers() })).toBeNull();
    expect(deletedCookieNames(response)).toContain("better-auth.session_token");
    expect(jar.names().filter(isAuthCookie)).toEqual([]);
    expect(renderCookieNames(response).filter(isAuthCookie)).toEqual([]);
  });

  it("leaves server action responses to set their own cookies", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    travel(10 * MINUTE);
    const response = await proxy(
      new NextRequest(`${APP_URL}/en/games`, {
        method: "POST",
        headers: jar.headers({ "Next-Action": "action-id" }),
      }),
    );

    expect(
      response.headers.getSetCookie().filter((cookie) => cookie.startsWith("better-auth.")),
    ).toEqual([]);
  });

  it("does not look up a session for visitors who are signed out", async () => {
    const handler = vi.spyOn(authModule.auth, "handler");

    await followLink(createCookieJar(), "/en/games");

    expect(handler).not.toHaveBeenCalled();
    handler.mockRestore();
  });

  it("still routes the locale", async () => {
    const response = await proxy(new NextRequest(`${APP_URL}/`));

    expect(response.headers.get("location")).toBe(`${APP_URL}/en`);
  });

  it("keeps the cookies secure when the app runs on https", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const secureUrl = "https://app.test";
    const { auth } = await loadAuth(keycloak, secureUrl);
    const secureProxy = (await import("@/proxy")).default;
    const jar = createCookieJar();
    await signIn(auth, jar, secureUrl);
    const openPage = async () => {
      const response = await secureProxy(
        new NextRequest(`${secureUrl}/en/games`, { headers: jar.headers() }),
      );
      jar.absorb(response.headers);
      return response.headers
        .getSetCookie()
        .filter((cookie) => cookie.startsWith("__Secure-better-auth."));
    };

    travel(10 * MINUTE);
    const renewed = await openPage();
    travel(61 * MINUTE);
    const deleted = await openPage();

    expect(renewed).toContainEqual(expect.stringMatching(/^__Secure-better-auth\.session_data=[^;]/));
    expect(deleted).toContainEqual(
      expect.stringMatching(/^__Secure-better-auth\.session_token=;.*max-age=0/i),
    );
    for (const cookie of [...renewed, ...deleted]) expect(cookie).toMatch(/; secure(;|$)/i);
  });
});

describe("a session that has ended", () => {
  it("a refused renewal renders the page for a visitor and ends the session on a full load", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;

    const response = await visit(jar, "document");

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(setCookieNames(response).filter(isAuthCookie).sort()).toEqual(names);
    expect(deletedCookieNames(response).sort()).toEqual(names);
    expect(jar.names()).toEqual([]);
  });

  it("a refused renewal renders the page for a visitor and sends no deletion for a link inside the app", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;

    const response = await visit(jar, "empty");

    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(setCookieNames(response).filter(isAuthCookie)).toEqual([]);
    expect(jar.names()).toEqual(names);
  });

  it("a session that ran out sends no deletion for a link inside the app", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    travel(61 * MINUTE);

    const link = await visit(jar, "empty");
    expect(renderCookieNames(link)).toEqual(["NEXT_LOCALE"]);
    expect(setCookieNames(link).filter(isAuthCookie)).toEqual([]);

    const page = await visit(jar, "document");
    expect(deletedCookieNames(page)).toContain("better-auth.session_token");
    expect(jar.names()).toEqual([]);
  });

  it.each([
    ["a refresh token, once its token has expired", 10, { refreshToken: "" }],
    ["an access token", 1, { accessToken: "", refreshToken: "" }],
  ])("a session without %s is ended", async (_what, minutes, change) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    await runServerAction(jar, () =>
      authModule.storeSession(jar.headers(), { ...renewed, ...change }),
    );
    travel(minutes * MINUTE);

    const response = await visit(jar, "document");

    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(jar.names()).toEqual([]);
  });

  it("a session whose account cookie is gone is ended", async () => {
    const jar = await createSignedInJar(authModule.auth);
    dropAccountCookie(jar);

    await visit(jar, "document");

    expect(jar.names()).toEqual([]);
  });

  it.each([
    ["valid", 0],
    ["expired", 6],
  ])("a session with someone else's %s tokens is ended", async (_state, minutes) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await mixTwoPeople(authModule, keycloak);
    const before = keycloak.refreshes;
    travel(minutes * MINUTE);

    const response = await visit(jar, "document");

    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(jar.names()).toEqual([]);
    expect(keycloak.refreshes).toBe(before);
  });

  it("an outage leaves the session and its cookies alone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];

    const response = await visit(jar, "document");

    expect(deletedCookieNames(response)).toEqual([]);
    expect(renderCookieNames(response).filter(isAuthCookie).sort()).toEqual(names);
    expect(jar.names().filter(isAuthCookie)).toEqual(names);
  });

  it.each([
    ["checked", "importKey"],
    ["extended", "encrypt"],
  ] as const)("a session that cannot be %s is left alone", async (_what, operation) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    const fault = breakCrypto(operation);

    const response = await visit(jar, "document");
    fault.mockRestore();

    expect(setCookieNames(response).filter(isAuthCookie)).toEqual([]);
    expect(renderCookieNames(response).filter(isAuthCookie).sort()).toEqual(names);
    expect(jar.names().filter(isAuthCookie)).toEqual(names);
  });

  it("a session that cannot be checked while its token is fetched is not ended", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    const answer = authModule.auth.handler;
    vi.spyOn(authModule.auth, "handler").mockImplementationOnce(async (request) => {
      const session = await answer(request);
      breakCrypto("importKey");
      return session;
    });

    const response = await visit(jar, "document");
    vi.restoreAllMocks();

    expect(deletedCookieNames(response)).toEqual([]);
    expect(renderCookieNames(response).filter(isAuthCookie).sort()).toEqual(names);
    expect(await authModule.readStoredSession(jar.headers())).not.toBeNull();
  });

  it("split cookies are all deleted, the locale cookie is not", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    keycloak.tokenPadding = 6000;
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    expect(names).toContain("better-auth.account_data.1");
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;

    const response = await visit(jar, "document");

    expect(deletedCookieNames(response).sort()).toEqual(names);
    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
  });
});

describe("the pages that go through the proxy", () => {
  const matches = (path: string) =>
    unstable_doesMiddlewareMatch({ config, url: `${APP_URL}${path}` });

  it.each([
    "/",
    "/games",
    "/user/jane.doe",
    ...routing.locales.flatMap((locale) => [
      `/${locale}`,
      `/${locale}/games`,
      `/${locale}/user/jane.doe`,
    ]),
  ])("%s does", (path) => {
    expect(matches(path)).toBe(true);
  });

  it.each([
    "/icon.svg",
    "/playground-logo.svg",
    "/sports/x.svg",
    "/_next/static/chunks/app.js",
    "/_next/image",
    "/api/health",
    "/api/games/7/live",
    "/api/auth/get-session",
  ])("%s does not", (path) => {
    expect(matches(path)).toBe(false);
  });

  it("the locales written into the matcher are the routing's locales", () => {
    const [, underLocale] = config.matcher;
    expect(underLocale).toBe(`/:locale(${routing.locales.join("|")})/:path*`);
  });

  it("a profile with a dot gets a renewed token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    travel(6 * MINUTE);

    const response = await visit(jar, "document", "/en/user/jane.doe");

    const rendered = await authModule.readStoredSession(renderHeaders(response));
    expect(rendered?.accessToken).toBe(`stub-access-${keycloak.issued}`);
    expect(rendered?.expiresAt).toBeGreaterThan(Date.now());
  });
});
