// @vitest-environment node
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../tests/fixtures/keycloak-stub";
import {
  APP_URL,
  createCookieJar,
  loadAuth,
  MINUTE,
  REFRESH_OUTAGES,
  signIn,
  travel,
  type AuthModule,
  type CookieJar,
} from "./helpers/keycloak-auth";

let keycloak: KeycloakStub;
let authModule: AuthModule;
let proxy: (request: NextRequest) => Promise<Response>;

async function followLink(jar: CookieJar, path: string) {
  const response = await proxy(
    new NextRequest(`${APP_URL}${path}`, {
      headers: jar.headers({ RSC: "1", "Next-Url": path }),
    }),
  );
  jar.absorb(response.headers);
  return response;
}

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
  proxy = (await import("@/proxy")).default;
});

afterEach(async () => {
  vi.useRealTimers();
  keycloak.available = true;
  keycloak.failRefresh = null;
  keycloak.tokenDelay = 0;
  keycloak.tokenPadding = 0;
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
      renewed.push(setCookieNames(response).includes("better-auth.session_data"));
    }

    expect(renewed.every(Boolean)).toBe(true);
    expect(keycloak.refreshes - refreshesBefore).toBe(110);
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
    const authCookie = (name: string) => name.startsWith("better-auth.");
    expect(deletedCookieNames(response)).toContain("better-auth.session_token");
    expect(jar.names().filter(authCookie)).toEqual([]);
    expect(renderCookieNames(response).filter(authCookie)).toEqual([]);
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
