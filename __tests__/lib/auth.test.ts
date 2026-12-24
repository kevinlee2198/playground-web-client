// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  KEYCLOAK_STUB_CLIENT_ID,
  KEYCLOAK_STUB_PROFILE,
  startKeycloakStub,
  type KeycloakStub,
} from "../../tests/fixtures/keycloak-stub";
import {
  APP_URL,
  answerWith,
  createCookieJar,
  createSignedInJar,
  dropAccountCookie,
  getKeycloakTokens,
  hasEnds,
  loadAuth,
  MINUTE,
  mixTwoPeople,
  readSessionOverHttp,
  REFRESH_OUTAGES,
  runPastKeycloakTimeout,
  sessionKeyOf,
  setCookie,
  signIn,
  signOut,
  travel,
  type AuthModule,
  type CookieJar,
} from "../helpers/keycloak-auth";

let keycloak: KeycloakStub;
let authModule: AuthModule;

function maxAgeOf(headers: Headers, name: string) {
  const line = headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`));
  return line?.match(/max-age=(\d+)/i)?.[1];
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
});

afterEach(() => {
  vi.useRealTimers();
  keycloak.available = true;
  keycloak.refuseRefresh = false;
  keycloak.failRefresh = null;
  keycloak.tokenDelay = 0;
  keycloak.profile = { ...KEYCLOAK_STUB_PROFILE };
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("signing in with Keycloak", () => {
  it("goes through the social provider path with PKCE and comes back to /api/auth/callback/keycloak", async () => {
    const jar = createCookieJar();
    const { authorizeUrl, callback } = await signIn(authModule.auth, jar);

    expect(authorizeUrl.searchParams.get("redirect_uri")).toBe(
      `${APP_URL}/api/auth/callback/keycloak`,
    );
    expect(authorizeUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe(`${APP_URL}/en`);
    expect(jar.names()).toEqual([
      "better-auth.account_data",
      "better-auth.session_data",
      "better-auth.session_token",
    ]);
  });

  it("keeps the session and the Keycloak tokens for one hour", async () => {
    const { callback } = await signIn(authModule.auth, createCookieJar());

    expect(maxAgeOf(callback.headers, "better-auth.session_data")).toBe("3600");
    expect(maxAgeOf(callback.headers, "better-auth.account_data")).toBe("3600");
  });

  it("keeps no user, account or session in server memory", async () => {
    await signIn(authModule.auth, createCookieJar());

    const { adapter } = await authModule.auth.$context;
    const counts = await Promise.all(
      ["user", "account", "session"].map((model) => adapter.count({ model })),
    );
    expect(counts).toEqual([0, 0, 0]);
  });

  it("signs out without sending the person to Keycloak, and can sign in again at once", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    const answer = await signOut(authModule.auth, jar);

    const body = await answer.json();
    expect(Object.keys(body).sort()).toEqual(["redirect", "subject", "success", "url"]);
    expect([body.success, body.redirect]).toEqual([true, true]);
    expect(typeof body.url).toBe("string");
    expect(body.subject === KEYCLOAK_STUB_PROFILE.sub).toBe(true);
    expect(answer.headers.get("location")).toBeNull();
    expect(jar.names()).toEqual(["better-auth.ended_sessions"]);

    await signIn(authModule.auth, jar);
    const session = await authModule.auth.api.getSession({ headers: jar.headers() });
    expect(session?.user.email).toBe("testuser@example.com");
  });
});

describe("routes the app never asks for in the browser", () => {
  it("refuses a sign-in with a posted Keycloak ID token and leaves nothing behind", async () => {
    await signIn(authModule.auth, createCookieJar());

    const response = await authModule.auth.handler(
      new Request(`${APP_URL}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: APP_URL },
        body: JSON.stringify({
          provider: "keycloak",
          idToken: { token: keycloak.lastIdToken, accessToken: "chosen-by-the-caller" },
        }),
      }),
    );

    expect(response.status).toBe(404);
    expect(response.headers.getSetCookie()).toEqual([]);
    const { adapter } = await authModule.auth.$context;
    const counts = await Promise.all(
      ["user", "account", "session"].map((model) => adapter.count({ model })),
    );
    expect(counts).toEqual([0, 0, 0]);
  });

  it("answers 404 for routes that hand out tokens or account data, change the identity Keycloak gave, or end sessions unnoticed", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    const request = (method: string, path: string) =>
      authModule.auth.handler(
        new Request(`${APP_URL}/api/auth${path}`, {
          method,
          headers: jar.headers({ "content-type": "application/json", origin: APP_URL }),
          body: method === "POST" ? JSON.stringify({ useAccountCookie: true }) : undefined,
        }),
      );

    const disabled = await Promise.all([
      request("POST", "/refresh-token"),
      request("GET", "/account-info"),
      request("GET", "/list-accounts"),
      request("GET", "/list-sessions"),
      request("POST", "/update-user"),
      request("POST", "/update-session"),
      request("POST", "/link-social"),
      request("POST", "/unlink-account"),
      request("POST", "/revoke-session"),
      request("POST", "/revoke-sessions"),
      request("POST", "/revoke-other-sessions"),
    ]);
    expect(disabled.map((response) => response.status)).toEqual(Array(11).fill(404));

    const kept = await Promise.all([
      request("GET", "/get-session"),
      request("POST", "/get-access-token?provider=keycloak"),
    ]);
    expect(kept.map((response) => response.status)).toEqual([200, 200]);
  });
});

describe.each<[string, (jar: CookieJar) => unknown]>([
  ["open", () => {}],
  ["signed out", (jar) => signOut(authModule.auth, jar)],
  ["past its hour", () => travel(51 * MINUTE)],
])("a route for an account that Keycloak owns, with a session that is %s", (_state, end) => {
  it.each([
    ["POST", "/verify-password"],
    ["POST", "/change-email"],
    ["POST", "/change-password"],
    ["POST", "/delete-user"],
    ["GET", "/delete-user/callback?token=a-token"],
    ["POST", "/sign-in/email"],
    ["POST", "/sign-up/email"],
    ["POST", "/send-verification-email"],
    ["GET", "/verify-email?token=a-token"],
    ["POST", "/request-password-reset"],
    ["POST", "/reset-password"],
  ])(
    "%s %s is closed and sends no cookie",
    async (method, path) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = createCookieJar();
      await signIn(authModule.auth, jar);
      travel(10 * MINUTE);
      const headers = jar.headers({ "content-type": "application/json", origin: APP_URL });
      await end(jar);

      const response = await authModule.auth.handler(
        new Request(`${APP_URL}/api/auth${path}`, {
          method,
          headers,
          body:
            method === "POST"
              ? JSON.stringify({
                  name: "New Person",
                  email: "new@example.com",
                  password: "a-password",
                  currentPassword: "a-password",
                  newPassword: "another-password",
                  newEmail: "new@example.com",
                })
              : undefined,
        }),
      );

      expect(response.headers.getSetCookie().length).toBe(0);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("Not Found");
    },
  );
});

it.each([
  ["without a session", false],
  ["with a session", true],
])("a password reset link leads back with an error and sends no cookie, %s", async (_who, isOpen) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const jar = createCookieJar();
  if (isOpen) await signIn(authModule.auth, jar);
  travel(10 * MINUTE);
  const follow = (callbackURL: string) =>
    authModule.auth.handler(
      new Request(
        `${APP_URL}/api/auth/reset-password/a-token?callbackURL=${encodeURIComponent(callbackURL)}`,
        { headers: jar.headers() },
      ),
    );

  const own = await follow("/en");
  const foreign = await follow("https://other.test/");

  expect([own.status, foreign.status]).toEqual([302, 403]);
  expect(own.headers.get("location")).toBe(`${APP_URL}/en?error=INVALID_TOKEN`);
  expect(foreign.headers.get("location")).toBeNull();
  expect([own, foreign].flatMap(({ headers }) => headers.getSetCookie()).length).toBe(0);
});

describe("signing in again", () => {
  it("shows the name and email Keycloak has now", async () => {
    keycloak.profile = { ...KEYCLOAK_STUB_PROFILE, name: "Old Name", email: "old@example.com" };
    await signIn(authModule.auth, createCookieJar());

    keycloak.profile = { ...KEYCLOAK_STUB_PROFILE, name: "New Name", email: "new@example.com" };
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    const session = await authModule.auth.api.getSession({ headers: jar.headers() });
    expect(session?.user).toMatchObject({ name: "New Name", email: "new@example.com" });
  });

  it("works for the same person signing in from several places at once", async () => {
    const callbacks = [];
    for (let round = 0; round < 5; round++) {
      const signIns = [1, 2, 3].map(() => signIn(authModule.auth, createCookieJar()));
      callbacks.push(...(await Promise.all(signIns)).map(({ callback }) => callback));
    }

    expect(callbacks.map((callback) => callback.headers.get("location"))).toEqual(
      Array(15).fill(`${APP_URL}/en`),
    );
  });

  it("never signs someone in as the person who had their email before", async () => {
    keycloak.profile = { sub: "first-owner", name: "First Owner", email: "shared@example.com" };
    const firstJar = createCookieJar();
    await signIn(authModule.auth, firstJar);
    const first = await authModule.auth.api.getSession({ headers: firstJar.headers() });

    keycloak.profile = { sub: "second-owner", name: "Second Owner", email: "shared@example.com" };
    const secondJar = createCookieJar();
    await signIn(authModule.auth, secondJar);
    const second = await authModule.auth.api.getSession({ headers: secondJar.headers() });

    expect(second?.user.name).toBe("Second Owner");
    expect(second?.user.id).not.toBe(first?.user.id);
  });

  it("does not join a Keycloak sign-in to another person who is still stored with the same email", async () => {
    const { adapter, internalAdapter } = await authModule.auth.$context;
    const other = await adapter.create<{ id: string }>({
      model: "user",
      data: {
        name: "Someone Else",
        email: KEYCLOAK_STUB_PROFILE.email,
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    try {
      const jar = createCookieJar();
      const { callback } = await signIn(authModule.auth, jar);

      expect(callback.headers.get("location")).toContain("error=account_not_linked");
      expect(jar.names()).not.toContain("better-auth.session_token");
    } finally {
      await internalAdapter.deleteUser(other.id);
    }
  });
});

describe("with the rate limiter on, as in production", () => {
  beforeAll(async () => {
    (await authModule.auth.$context).rateLimit.enabled = true;
  });

  afterAll(async () => {
    (await authModule.auth.$context).rateLimit.enabled = false;
  });

  it("lets several people behind one address sign in at the same moment", async () => {
    const callbacks = [];
    for (let person = 0; person < 6; person++) {
      callbacks.push((await signIn(authModule.auth, createCookieJar())).callback);
    }

    expect(callbacks.map((callback) => callback.headers.get("location"))).toEqual(
      Array(6).fill(`${APP_URL}/en`),
    );
  });
});

describe("the session", () => {
  it("ends after an hour without activity", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    travel(61 * MINUTE);

    expect(await authModule.auth.api.getSession({ headers: jar.headers() })).toBeNull();
  });

  it("is renewed for another hour when it is read after its first five minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    travel(4 * MINUTE);
    const early = await authModule.auth.api.getSession({
      headers: jar.headers(),
      returnHeaders: true,
    });
    expect(early.headers.getSetCookie()).toEqual([]);

    travel(2 * MINUTE);
    const renewal = await authModule.auth.api.getSession({
      headers: jar.headers(),
      returnHeaders: true,
    });
    jar.absorb(renewal.headers);
    expect(maxAgeOf(renewal.headers, "better-auth.session_data")).toBe("3600");
    expect(maxAgeOf(renewal.headers, "better-auth.account_data")).toBe("3600");

    travel(59 * MINUTE);
    const session = await authModule.auth.api.getSession({ headers: jar.headers() });
    expect(session?.user.email).toBe("testuser@example.com");
  });
});

async function jarWithoutAccountCookie() {
  const jar = await createSignedInJar(authModule.auth);
  dropAccountCookie(jar);
  return jar;
}

describe("Sign Out", () => {
  async function pressSignOut(jar: CookieJar) {
    const response = await signOut(authModule.auth, jar);
    const { url, subject } = (await response.json()) as { url: string; subject: string | null };
    const { origin, pathname, searchParams } = new URL(url);
    const { id_token_hint: hint = null, ...query } = Object.fromEntries(searchParams);
    return { address: origin + pathname, query, hint, subject };
  }

  it("answers with Keycloak's address, the ID token and the person", async () => {
    const answer = await pressSignOut(await createSignedInJar(authModule.auth));

    expect(answer.address).toBe(`${authModule.keycloakIssuer}/protocol/openid-connect/logout`);
    expect(answer.query).toEqual({
      client_id: KEYCLOAK_STUB_CLIENT_ID,
      post_logout_redirect_uri: APP_URL,
    });
    expect(answer.hint === keycloak.lastIdToken).toBe(true);
    expect(answer.subject === KEYCLOAK_STUB_PROFILE.sub).toBe(true);
  });

  it.each<[string, () => void]>([
    ["Keycloak answers", () => {}],
    ["Keycloak refuses to renew", () => (keycloak.refuseRefresh = true)],
    ["Keycloak is down", () => (keycloak.available = false)],
  ])("sends an expired ID token without asking Keycloak first, when %s", async (_how, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    const refreshesBefore = keycloak.refreshes;
    travel(10 * MINUTE);
    arrange();

    const answer = await pressSignOut(jar);

    expect(answer.hint === keycloak.lastIdToken).toBe(true);
    expect(answer.subject === KEYCLOAK_STUB_PROFILE.sub).toBe(true);
    expect(keycloak.refreshes).toBe(refreshesBefore);
    expect(jar.names()).toEqual(["better-auth.ended_sessions"]);
  });

  it("sends the ID token that another request has renewed meanwhile", async () => {
    const jar = await createSignedInJar(authModule.auth);
    const old = keycloak.lastIdToken;
    await authModule.renewKeycloakTokens(jar.headers());
    expect(keycloak.lastIdToken === old).toBe(false);

    const answer = await pressSignOut(jar);

    expect(answer.hint === keycloak.lastIdToken).toBe(true);
  });

  it("writes the key of the session it ends into the cookie ended_sessions", async () => {
    const jar = await createSignedInJar(authModule.auth);
    const ended = sessionKeyOf(jar);

    await pressSignOut(jar);

    expect(jar.names()).toEqual(["better-auth.ended_sessions"]);
    expect(hasEnds(jar, [ended])).toBe(true);
  });

  it.each<[string, () => Promise<CookieJar>, string[]]>([
    ["without a session", async () => createCookieJar(), []],
    [
      "with another person's account cookie",
      () => mixTwoPeople(authModule, keycloak),
      ["better-auth.ended_sessions"],
    ],
    [
      "without the account cookie",
      jarWithoutAccountCookie,
      ["better-auth.ended_sessions"],
    ],
    [
      "with session cookies that cannot be read",
      async () => {
        const jar = await createSignedInJar(authModule.auth);
        setCookie(jar, "session_token", "spoiled");
        setCookie(jar, "session_data", "spoiled");
        return jar;
      },
      [],
    ],
  ])("%s: no hint, nobody named, and the cookies go", async (_what, prepare, left) => {
    const jar = await prepare();

    const answer = await pressSignOut(jar);

    expect([answer.hint === null, answer.subject === null]).toEqual([true, true]);
    expect(answer.query.client_id).toBe(KEYCLOAK_STUB_CLIENT_ID);
    expect(jar.names()).toEqual(left);
  });

  it("a second press after the session has ended still leads to Keycloak", async () => {
    const jar = await createSignedInJar(authModule.auth);
    const late = createCookieJar();
    for (const pair of (jar.headers().get("cookie") ?? "").split("; ")) {
      late.absorb(new Headers({ "set-cookie": pair }));
    }
    await pressSignOut(jar);

    const { hint, subject } = await pressSignOut(late);
    expect([hint === null, subject === null]).toEqual([true, true]);
    expect(late.names()).toEqual(["better-auth.ended_sessions"]);
  });
});

describe("/get-session", () => {
  async function readsSession(jar: CookieJar) {
    const response = await readSessionOverHttp(authModule.auth, jar.headers());
    return { answer: await response.json(), setCookies: response.headers.getSetCookie() };
  }

  it("names the person", async () => {
    const jar = await createSignedInJar(authModule.auth);

    const { answer } = await readsSession(jar);

    expect(Object.keys(answer).sort()).toEqual(["session", "subject", "user"]);
    expect(answer.subject === KEYCLOAK_STUB_PROFILE.sub).toBe(true);
    expect(answer.user.email).toBe(KEYCLOAK_STUB_PROFILE.email);
  });

  it.each<[string, () => Promise<CookieJar>]>([
    ["without the account cookie", jarWithoutAccountCookie],
    ["with another person's account cookie", () => mixTwoPeople(authModule, keycloak)],
  ])("names nobody %s", async (_what, prepare) => {
    const { answer } = await readsSession(await prepare());

    expect(typeof answer.user.id).toBe("string");
    expect(answer.subject === null).toBe(true);
  });

  it("is still null when nobody is signed in", async () => {
    expect((await readsSession(createCookieJar())).answer === null).toBe(true);
  });

  it.each([
    ["not due to be renewed", 4, []],
    [
      "due to be renewed",
      6,
      ["better-auth.account_data", "better-auth.session_data", "better-auth.session_token"],
    ],
  ])("sends each cookie once with a session %s", async (_age, minutes, names) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await createSignedInJar(authModule.auth);
    travel(minutes * MINUTE);

    const { setCookies } = await readsSession(jar);

    expect(setCookies.map((cookie) => cookie.split("=")[0]).sort()).toEqual(names);
  });
});

describe("getKeycloakTokens", () => {
  it("reads the access token from the account cookie", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);

    const tokens = await getKeycloakTokens(authModule, jar.headers());

    expect(tokens.accessToken).toBe(`stub-access-${keycloak.issued}`);
    expect(tokens.idToken).toBe(keycloak.lastIdToken);
  });

  it("refreshes an expired access token with the stored refresh token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    const refreshesBefore = keycloak.refreshes;

    travel(5 * MINUTE);
    const tokens = await getKeycloakTokens(authModule, jar.headers());

    expect(keycloak.refreshes).toBe(refreshesBefore + 1);
    expect(keycloak.lastTokenRequest.get("grant_type")).toBe("refresh_token");
    expect(tokens.accessToken).toBe(`stub-access-${keycloak.issued}`);
  });

  it("gives up on a Keycloak that does not answer within five seconds", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    await expect(
      runPastKeycloakTimeout(keycloak, getKeycloakTokens(authModule, jar.headers())),
    ).rejects.toMatchObject({ body: { code: "KEYCLOAK_TIMEOUT" } });
  });

  it("asks Keycloak before it gives up, even when the request is slow to arrive", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    const realFetch = globalThis.fetch;
    const realSetTimeout = globalThis.setTimeout;
    const slowFetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      await new Promise((resolve) => realSetTimeout(resolve, 200));
      return realFetch(input, init);
    });
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    await expect(
      runPastKeycloakTimeout(keycloak, getKeycloakTokens(authModule, jar.headers())),
    ).rejects.toMatchObject({ body: { code: "KEYCLOAK_TIMEOUT" } });
    slowFetch.mockRestore();
    expect(keycloak.lastTokenRequest.get("grant_type")).toBe("refresh_token");
  });

  it("fails when Keycloak refuses the refresh token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    keycloak.refuseRefresh = true;

    travel(5 * MINUTE);

    await expect(getKeycloakTokens(authModule, jar.headers())).rejects.toMatchObject({
      body: { code: "KEYCLOAK_REFRESH_REFUSED" },
    });
  });
});

describe("getKeycloakTokens when the refresh fails without a refusal", () => {
  it.each(REFRESH_OUTAGES)(
    "reports an outage on %s and refreshes once Keycloak recovers",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = createCookieJar();
      await signIn(authModule.auth, jar);
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);

      await expect(getKeycloakTokens(authModule, jar.headers())).rejects.toMatchObject({
        body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
      });

      keycloak.failRefresh = null;
      const tokens = await getKeycloakTokens(authModule, jar.headers());
      expect(tokens.accessToken).toBe(`stub-access-${keycloak.issued}`);
    },
  );

  it("tells an outage from a refusal when both happen at once", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jars = [createCookieJar(), createCookieJar()];
    for (const jar of jars) await signIn(authModule.auth, jar);
    travel(5 * MINUTE);
    const answers = [503, 400];
    keycloak.failRefresh = (res) =>
      answerWith(answers.shift() ?? 500, '{"error":"invalid_grant"}')(res);

    const results = await Promise.allSettled(
      jars.map((jar) => getKeycloakTokens(authModule, jar.headers())),
    );

    const codes = results.map((result) =>
      result.status === "rejected" ? result.reason.body.code : "refreshed",
    );
    expect(codes.sort()).toEqual(["FAILED_TO_GET_ACCESS_TOKEN", "KEYCLOAK_REFRESH_REFUSED"]);
  });

  it("still recognizes a refusal after a discovery that was retried", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    keycloak.available = false;
    const startedDuringOutage = await loadAuth(keycloak);
    keycloak.available = true;
    keycloak.refuseRefresh = true;
    travel(5 * MINUTE);

    await expect(getKeycloakTokens(startedDuringOutage, jar.headers())).rejects.toMatchObject({
      body: { code: "KEYCLOAK_REFRESH_REFUSED" },
    });
  });
});

describe("when Keycloak is down while the server starts", () => {
  it("keeps the session and serves tokens again once Keycloak is back, without a restart", async () => {
    const jar = createCookieJar();
    await signIn(authModule.auth, jar);
    keycloak.available = false;
    const startedDuringOutage = await loadAuth(keycloak);

    await expect(getKeycloakTokens(startedDuringOutage, jar.headers())).rejects.toMatchObject({
      body: { code: "PROVIDER_NOT_SUPPORTED" },
    });
    const session = await startedDuringOutage.auth.api.getSession({ headers: jar.headers() });
    expect(session?.user.email).toBe("testuser@example.com");

    keycloak.available = true;
    const tokens = await getKeycloakTokens(startedDuringOutage, jar.headers());
    expect(tokens.accessToken).toBe(`stub-access-${keycloak.issued}`);
  });
});
