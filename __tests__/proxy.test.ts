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
  endedSessions,
  getKeycloakTokens,
  loadAuth,
  MINUTE,
  mixTwoPeople,
  readSessionOverHttp,
  REFRESH_OUTAGES,
  resetKeycloak,
  setCookie,
  signIn,
  signInAsSecondPerson,
  signOut,
  startNewProcess,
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

async function expectEnded(jar: CookieJar) {
  expect(jar.names()).toContain("better-auth.session_token");
  expect((await authModule.readStoredSession(jar.headers())) === null).toBe(true);
  const answer = await readSessionOverHttp(authModule.auth, jar.headers());
  expect((await answer.json()) === null).toBe(true);
  expect(setCookieNames(answer)).toEqual([]);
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

    const rendered = await getKeycloakTokens(authModule, renderHeaders(response));
    const stored = await getKeycloakTokens(authModule, jar.headers());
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
    const rendered = await getKeycloakTokens(authModule, renderHeaders(response));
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
      await expect(getKeycloakTokens(authModule, renderHeaders(response))).rejects.toMatchObject({
        body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
      });

      keycloak.failRefresh = null;
      await followLink(jar, "/en/games");
      const tokens = await getKeycloakTokens(authModule, jar.headers());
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
    expect(setCookieNames(response).filter(isAuthCookie)).toEqual([]);
    expect(jar.names().filter(isAuthCookie)).toEqual(["better-auth.session_token"]);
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

  describe("a change that Next hands on by the route's own path, /[locale]/…", () => {
    const send = (path: string, method: string, jar = createCookieJar()) =>
      proxy(
        new NextRequest(`${APP_URL}${path}`, {
          method,
          headers: jar.headers({ "Next-Action": "action-id", "X-Action-Forwarded": "1" }),
        }),
      );

    it.each(["/[locale]", "/[locale]/game/[id]", "/[locale]/settings/privacy"])(
      "POST %s goes on as it came",
      async (path) => {
        const response = await send(path, "POST", await createSignedInJar(authModule.auth));

        expect(response.status).toBe(200);
        expect([...response.headers]).toEqual([["x-middleware-next", "1"]]);
      },
    );

    it.each([
      ["GET", "/[locale]/game/[id]", "/en/[locale]/game/[id]"],
      ["HEAD", "/[locale]/game/[id]", "/en/[locale]/game/[id]"],
      ["GET", "/[locale]", "/en/[locale]"],
      ["POST", "/[locale]x/game", "/en/[locale]x/game"],
      ["POST", "/[LOCALE]/game", "/en/[LOCALE]/game"],
      ["POST", "/x/[locale]/game", "/en/x/[locale]/game"],
      ["POST", "/%5Blocale%5D/game", "/en/%5Blocale%5D/game"],
      ["POST", "/games", "/en/games"],
    ])("%s %s is led to the default locale", async (method, path, location) => {
      const response = await send(path, method);

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`${APP_URL}${location}`);
    });

    it.each(["/en/games", "/en/[locale]/game"])("POST %s keeps its locale", async (path) => {
      const response = await send(path, "POST");

      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("x-middleware-request-x-next-intl-locale")).toBe("en");
    });

    it("GET still renews the session", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await createSignedInJar(authModule.auth);
      travel(6 * MINUTE);

      const response = await send("/[locale]/game/[id]", "GET", jar);

      expect(response.status).toBe(307);
      expect(setCookieNames(response)).toEqual(
        expect.arrayContaining(["better-auth.account_data", "better-auth.session_data"]),
      );
    });

    it("a token it renews reaches the next page, though its cookies never reach the browser", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      keycloak.singleUseRefresh = true;
      const jar = await createSignedInJar(authModule.auth);
      const { readToken } = await import("@/lib/graphql/access-token");
      const before = keycloak.refreshes;
      travel(6 * MINUTE);

      const { responseHeaders } = await runServerAction({ ...jar, absorb: () => {} }, async () => {
        const token = await readToken();
        if (token.kind === "token") await token.keep();
      });
      expect(responseHeaders.getSetCookie().length).toBeGreaterThan(0);
      const page = await visit(jar, "document");

      const rendered = await authModule.readStoredSession(renderHeaders(page));
      const stored = await authModule.readStoredSession(jar.headers());
      const renewed = `stub-access-${keycloak.issued}`;
      expect(keycloak.refreshes).toBe(before + 1);
      expect(rendered?.accessToken).toBe(renewed);
      expect(stored?.accessToken).toBe(renewed);
    });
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
    const cookiesOf = (response: Response) =>
      response.headers
        .getSetCookie()
        .filter((cookie) => cookie.startsWith("__Secure-better-auth."));
    const has = (cookies: string[], pattern: RegExp) =>
      cookies.some((cookie) => pattern.test(cookie));

    travel(10 * MINUTE);
    const page = await secureProxy(
      new NextRequest(`${secureUrl}/en/games`, { headers: jar.headers() }),
    );
    jar.absorb(page.headers);
    const renewed = cookiesOf(page);
    const signedOut = cookiesOf(await signOut(auth, jar, secureUrl));

    expect(has(renewed, /^__Secure-better-auth\.session_data=[^;]/)).toBe(true);
    expect(has(signedOut, /^__Secure-better-auth\.session_token=;.*max-age=0/i)).toBe(true);
    expect(has(signedOut, /^__Secure-better-auth\.ended_sessions=[^;]/)).toBe(true);
    const all = [...renewed, ...signedOut];
    expect(all.every((cookie) => /; secure(;|$)/i.test(cookie))).toBe(true);
  });
});

describe("a session that has ended", () => {
  it("a refused renewal renders the page for a visitor and remembers the end on a full load", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;
    const others = ["better-auth.ended_sessions", "better-auth.oauth_state"];
    const headers = jar.headers({ "sec-fetch-dest": "document" });
    const cookies = [headers.get("cookie"), ...others.map((name) => `${name}=1`), "NEXT_LOCALE=en"];
    headers.set("cookie", cookies.join("; "));

    const response = await proxy(new NextRequest(`${APP_URL}/en/games`, { headers }));
    jar.absorb(response.headers);

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(renderCookieNames(response)).toEqual([...others, "NEXT_LOCALE"]);
    expect(setCookieNames(response).filter(isAuthCookie)).toEqual([]);
    expect(jar.names()).toEqual(names);
    keycloak.refuseRefresh = false;
    await expectEnded(jar);
  });

  it("a refused page load keeps next-intl's own cookie", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;
    const headers = jar.headers({ "sec-fetch-dest": "document" });
    headers.set("cookie", `${headers.get("cookie")}; NEXT_LOCALE=fr`);

    const response = await proxy(new NextRequest(`${APP_URL}/en/games`, { headers }));

    expect(renderCookieNames(response).filter(isAuthCookie)).toEqual([]);
    expect(setCookieNames(response)).toEqual(["NEXT_LOCALE"]);
  });

  it("a refused page load that is answered after a new sign-in leaves the new session alone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;
    const late = await proxy(
      new NextRequest(`${APP_URL}/en/games`, {
        headers: jar.headers({ "sec-fetch-dest": "document" }),
      }),
    );
    expect(renderCookieNames(late).filter(isAuthCookie)).toEqual([]);
    await signInAsSecondPerson(authModule.auth, keycloak, jar);

    jar.absorb(late.headers);

    const session = await authModule.readStoredSession(jar.headers());
    expect(session?.user.name).toBe("Second Person");
  });

  it("a refused session is asked for once, and once more after a restart", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;
    const before = keycloak.refreshes;
    await visit(jar, "document");
    await visit(jar, "document");
    expect(keycloak.refreshes).toBe(before + 1);

    authModule = await startNewProcess(keycloak);
    proxy = (await import("@/proxy")).default;
    await visit(jar, "document");
    await visit(jar, "document");

    expect(keycloak.refreshes).toBe(before + 2);
    await expectEnded(jar);
  });

  it("a refused session that cannot be named renders for a visitor and is ended by the next page load", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const jar = await createSignedInJar(authModule.auth);
    dropAccountCookie(jar);
    const answer = authModule.auth.handler;
    vi.spyOn(authModule.auth, "handler").mockImplementation(async (request) => {
      const response = await answer(request);
      if (request.url.includes("/get-access-token")) breakCrypto("importKey");
      return response;
    });

    const response = await visit(jar, "document");

    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(log.mock.calls).toEqual([["[auth] Ended session not noted:", "Error"]]);
    vi.restoreAllMocks();
    expect((await authModule.readStoredSession(jar.headers())) === null).toBe(false);
    await visit(jar, "document");
    await expectEnded(jar);
  });

  it("an invented session cookie is not remembered", async () => {
    const jar = createCookieJar();
    setCookie(jar, "session_token", encodeURIComponent(`${"a".repeat(32)}.${"A".repeat(43)}=`));
    const before = endedSessions().length;

    const response = await visit(jar, "document");
    await signOut(authModule.auth, jar);

    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(endedSessions().length).toBe(before);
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
    expect(setCookieNames(page).filter(isAuthCookie)).toEqual([]);
    await expectEnded(jar);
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
    await expectEnded(jar);
  });

  it("a session whose account cookie is gone is ended", async () => {
    const jar = await createSignedInJar(authModule.auth);
    dropAccountCookie(jar);

    await visit(jar, "document");

    await expectEnded(jar);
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
    await expectEnded(jar);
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

  it("split cookies are all kept from the render and left in the browser, the locale cookie is untouched", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    keycloak.tokenPadding = 6000;
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    expect(names).toContain("better-auth.account_data.1");
    travel(10 * MINUTE);
    keycloak.refuseRefresh = true;

    const response = await visit(jar, "document");

    expect(setCookieNames(response).filter(isAuthCookie)).toEqual([]);
    expect(jar.names()).toEqual(names);
    expect(renderCookieNames(response)).toEqual(["NEXT_LOCALE"]);
  });
});

describe("a session that ends while its page load waits for Keycloak", () => {
  async function answerAfter(jar: CookieJar, meanwhile: () => unknown, isTooSlow = false) {
    const headers = jar.headers({ "sec-fetch-dest": "document" });
    headers.set("cookie", `${headers.get("cookie")}; NEXT_LOCALE=fr`);
    const answer = authModule.auth.handler;
    vi.spyOn(authModule.auth, "handler").mockImplementation(async (request) => {
      const response = await answer(request);
      if (!request.url.includes("/get-access-token")) return response;
      await meanwhile();
      return isTooSlow ? new Promise<Response>(() => {}) : response;
    });
    const response = await proxy(new NextRequest(`${APP_URL}/en/games`, { headers }));
    vi.restoreAllMocks();
    return response;
  }

  describe.each([
    ["10 minutes old", 10 * MINUTE, false, 0],
    ["of which only the token is due", 5 * MINUTE - 3000, false, 0],
    ["10 minutes old, and Keycloak is too slow", 10 * MINUTE, true, 0],
    ["with a split account cookie", 10 * MINUTE, false, 6000],
  ])("%s", (_what, age, isTooSlow, padding) => {
    async function waitingJar() {
      vi.useFakeTimers({ toFake: ["Date"] });
      keycloak.tokenPadding = padding;
      const jar = await createSignedInJar(authModule.auth);
      expect(jar.names().includes("better-auth.account_data.1")).toBe(padding > 0);
      keycloak.tokenPadding = 0;
      travel(age);
      return jar;
    }

    it("leaves the person alone who signed in meanwhile", async () => {
      const jar = await waitingJar();
      let untouched = new Headers();
      const late = await answerAfter(
        jar,
        async () => {
          keycloak.tokenPadding = padding;
          await signInAsSecondPerson(authModule.auth, keycloak, jar);
          untouched = jar.headers();
        },
        isTooSlow,
      );

      jar.absorb(late.headers);
      const session = await authModule.readStoredSession(jar.headers());
      await visit(jar, "document");
      const afterNextLoad = await authModule.readStoredSession(untouched);

      expect(afterNextLoad?.user.name).toBe("Second Person");
      expect(session?.user.name).toBe("Second Person");
      expect(Boolean(session?.accessToken)).toBe(true);
      expect(setCookieNames(late)).toEqual(["NEXT_LOCALE"]);
      expect(renderCookieNames(late).filter(isAuthCookie)).toEqual([]);
    }, 15_000);

    it("does not come back after a Sign Out", async () => {
      const jar = await waitingJar();
      const late = await answerAfter(jar, () => signOut(authModule.auth, jar), isTooSlow);

      jar.absorb(late.headers);

      expect(jar.names().filter(isAuthCookie)).toEqual(["better-auth.ended_sessions"]);
      expect(setCookieNames(late)).toEqual(["NEXT_LOCALE"]);
      expect(renderCookieNames(late).filter(isAuthCookie)).toEqual([]);
    }, 15_000);
  });

  it("sends no cookies and remembers nothing when nobody can say whether it has ended", async () => {
    const logged: unknown[][] = [];
    vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(args));
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const names = jar.names();
    travel(10 * MINUTE);
    const before = endedSessions().length;

    const response = await answerAfter(jar, () => breakCrypto("importKey"));

    expect(setCookieNames(response)).toEqual(["NEXT_LOCALE"]);
    expect(renderCookieNames(response).filter(isAuthCookie).sort()).toEqual(names);
    expect(endedSessions().length).toBe(before);
    expect((await authModule.readStoredSession(jar.headers())) === null).toBe(false);
    expect(logged).toEqual([["[proxy] Ended session not checked:", "Error"]]);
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
