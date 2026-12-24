// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { APIError } from "better-auth/api";
import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  KEYCLOAK_STUB_PROFILE,
  startKeycloakStub,
  type KeycloakStub,
} from "../../tests/fixtures/keycloak-stub";
import {
  accountCookieIn,
  APP_URL,
  breakCrypto,
  cookieValue,
  createCookieJar,
  createSignedInJar,
  dropAccountCookie,
  dropCookie,
  endedSessions,
  endsIn,
  finishSignIn,
  getKeycloakTokens,
  hasEnds,
  keptRenewals,
  loadAuth,
  MINUTE,
  mixTwoPeople,
  readSessionOverHttp,
  REFRESH_OUTAGES,
  resetKeycloak,
  runPastKeycloakTimeout,
  sessionKeyOf,
  setCookie,
  signIn,
  signOut,
  spoilSignature,
  startNewProcess,
  startSignIn,
  travel,
  type AuthModule,
  type CookieJar,
} from "../helpers/keycloak-auth";
import { runServerAction } from "../helpers/next-request";

const { broken } = vi.hoisted(() => ({ broken: { read: false, write: false } }));
vi.mock("better-auth/cookies", async (importOriginal) => {
  const original = await importOriginal<typeof import("better-auth/cookies")>();
  const fail = () => Promise.reject(new APIError("INTERNAL_SERVER_ERROR"));
  return {
    ...original,
    getAccountCookie: (...args: Parameters<typeof original.getAccountCookie>) =>
      broken.read ? fail() : original.getAccountCookie(...args),
    setAccountCookie: (...args: Parameters<typeof original.setAccountCookie>) =>
      broken.write ? fail() : original.setAccountCookie(...args),
  };
});

const SECOND = 1000;

let keycloak: KeycloakStub;
let authModule: AuthModule;

function signedIn() {
  return createSignedInJar(authModule.auth);
}

function newestToken() {
  return `stub-access-${keycloak.issued}`;
}

async function storedToken(jar: CookieJar) {
  return (await authModule.readStoredSession(jar.headers()))?.accessToken;
}

async function renewedToken(headers: Headers, refusedToken?: string) {
  return (await authModule.renewKeycloakTokens(headers, refusedToken)).accessToken;
}

function renewAndStore(jar: CookieJar) {
  return runServerAction(jar, async () => {
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    await authModule.storeSession(jar.headers(), renewed);
    return renewed.accessToken;
  });
}

function fakeTime() {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
}

async function untilKeycloakSaw(refreshes: number) {
  while (keycloak.refreshes < refreshes) await new Promise((resolve) => setImmediate(resolve));
}

async function letAnswersArrive() {
  for (let round = 0; round < 200; round++) await new Promise((resolve) => setImmediate(resolve));
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
});

beforeEach(() => {
  keycloak.singleUseRefresh = true;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  broken.read = false;
  broken.write = false;
  resetKeycloak(keycloak);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("forcing a new token before the stored expiry", () => {
  it("getAccessToken never refreshes a token it believes valid", async () => {
    const jar = await signedIn();
    const before = keycloak.refreshes;
    await getKeycloakTokens(authModule, jar.headers());
    await getKeycloakTokens(authModule, jar.headers());
    expect(keycloak.refreshes).toBe(before);
  });

  it("renewKeycloakTokens gives a new token although the old one is still valid", async () => {
    const jar = await signedIn();
    const [before, old] = [keycloak.refreshes, await storedToken(jar)];
    const token = await renewedToken(jar.headers());
    expect(keycloak.refreshes).toBe(before + 1);
    expect(token).not.toBe(old);
    expect(token).toBe(newestToken());
  });

  it("half a minute before the expiry the ordinary call still gives the old token, the forced one a new one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    const old = await storedToken(jar);
    travel(4.5 * MINUTE);
    expect((await getKeycloakTokens(authModule, jar.headers())).accessToken === old).toBe(true);
    expect(await renewedToken(jar.headers())).not.toBe(old);
  });

  it("the same call stays closed to the browser", async () => {
    const jar = await signedIn();
    const response = await authModule.auth.handler(
      new Request(`${APP_URL}/api/auth/refresh-token`, {
        method: "POST",
        headers: jar.headers({ "content-type": "application/json", origin: APP_URL }),
        body: JSON.stringify({ useAccountCookie: true }),
      }),
    );
    expect(response.status).toBe(404);
  });

  it("a refused renewal ends the session", async () => {
    const jar = await signedIn();
    keycloak.refuseRefresh = true;
    const error = await authModule.renewKeycloakTokens(jar.headers()).catch((reason) => reason);
    expect(error).toMatchObject({ body: { code: "KEYCLOAK_REFRESH_REFUSED" } });
    expect(authModule.endsSession(error)).toBe(true);
  });

  it.each(REFRESH_OUTAGES)("a renewal that ends in %s keeps the session", async (_why, fail) => {
    const jar = await signedIn();
    keycloak.failRefresh = fail;
    const error = await authModule.renewKeycloakTokens(jar.headers()).catch((reason) => reason);
    expect(error).toMatchObject({ body: { code: "FAILED_TO_REFRESH_ACCESS_TOKEN" } });
    expect(authModule.endsSession(error)).toBe(false);
  });

  it("a session without a refresh token can never be renewed, which ends it", async () => {
    const jar = await signedIn();
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    await runServerAction(jar, () =>
      authModule.storeSession(jar.headers(), { ...renewed, refreshToken: "" }),
    );
    const error = await authModule.renewKeycloakTokens(jar.headers()).catch((reason) => reason);
    expect(error).toMatchObject({ body: { code: "REFRESH_TOKEN_NOT_FOUND" } });
    expect(authModule.endsSession(error)).toBe(true);
  });
});

describe("one renewal for everyone who asks", () => {
  it("a shared renewal serves both with one refresh and leaves usable cookies", async () => {
    const jar = await signedIn();
    const before = keycloak.refreshes;
    const [one, two] = await Promise.all([renewAndStore(jar), renewAndStore(jar)]);
    expect([one.result, two.result]).toEqual([newestToken(), newestToken()]);
    expect(keycloak.refreshes).toBe(before + 1);
    expect(await storedToken(jar)).toBe(newestToken());
    expect(await renewedToken(jar.headers())).toBe(newestToken());
    expect(keycloak.refreshes).toBe(before + 2);
  });

  it("the ordinary renewal at expiry and the forced one share it too", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(5 * MINUTE);
    const before = keycloak.refreshes;
    const [ordinary, forced] = await Promise.all([
      getKeycloakTokens(authModule, jar.headers()),
      authModule.renewKeycloakTokens(jar.headers()),
    ]);
    expect(ordinary.accessToken).toBe(forced.accessToken);
    expect(keycloak.refreshes).toBe(before + 1);
  });

  it("a request that still carries the old cookies shortly afterwards gets the shared tokens", async () => {
    const jar = await signedIn();
    const late = jar.headers();
    await renewAndStore(jar);
    const before = keycloak.refreshes;
    expect(await renewedToken(late)).toBe(await storedToken(jar));
    expect(keycloak.refreshes).toBe(before);
  });

  it("two people never share a renewal", async () => {
    const [first, second] = [await signedIn(), await signedIn()];
    const [one, two] = await Promise.all([
      renewedToken(first.headers()),
      renewedToken(second.headers()),
    ]);
    expect(one).not.toBe(two);
  });

  it("two Keycloak realms never share a renewal, even for the same refresh token", async () => {
    const jar = await signedIn();
    await renewedToken(jar.headers());
    const otherKeycloak = await startKeycloakStub();
    try {
      const other = await loadAuth(otherKeycloak);
      await expect(other.renewKeycloakTokens(jar.headers())).rejects.toMatchObject({
        body: { code: "KEYCLOAK_REFRESH_REFUSED" },
      });
      expect(otherKeycloak.refreshes).toBe(1);
    } finally {
      vi.stubEnv("KEYCLOAK_URL", keycloak.url);
      await otherKeycloak.close();
    }
  });

  it("nobody can change the tokens that others will get", async () => {
    const jar = await signedIn();
    await renewedToken(jar.headers());
    expect(Object.isFrozen(keptRenewals().at(-1)?.tokens)).toBe(true);
  });

  it("a refusal reaches everyone who waited for it, and an outage is not remembered", async () => {
    const jar = await signedIn();
    const failure = () => authModule.renewKeycloakTokens(jar.headers()).catch((reason) => reason);
    keycloak.refuseRefresh = true;
    keycloak.tokenDelay = 200;
    const before = keycloak.refreshes;
    const refused = await Promise.all([failure(), failure()]);
    expect(refused.map(authModule.endsSession)).toEqual([true, true]);
    expect(keycloak.refreshes).toBe(before + 1);
    keycloak.tokenDelay = 0;

    keycloak.refuseRefresh = false;
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];
    expect(authModule.endsSession(await failure())).toBe(false);
    keycloak.failRefresh = null;
    expect(await renewedToken(jar.headers())).toBe(newestToken());
  });

  it("a renewal that was never stored still serves the same cookies ten minutes later", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    const before = keycloak.refreshes;
    const first = await renewedToken(jar.headers());
    travel(4 * MINUTE);
    expect(await renewedToken(jar.headers())).toBe(first);
    expect(keycloak.refreshes).toBe(before + 1);

    travel(6 * MINUTE);
    const second = await renewedToken(jar.headers());
    expect(second).not.toBe(first);
    expect(second).toBe(newestToken());
    expect(await renewedToken(jar.headers())).toBe(second);
    expect(keycloak.refreshes).toBe(before + 2);
  });

  it("a refused access token never comes back from the map", async () => {
    const jar = await signedIn();
    const first = await renewedToken(jar.headers());
    const before = keycloak.refreshes;
    const second = await renewedToken(jar.headers(), first);
    expect(second).not.toBe(first);
    expect(keycloak.refreshes).toBe(before + 1);
    expect(await renewedToken(jar.headers(), first)).toBe(second);
    expect(keycloak.refreshes).toBe(before + 1);
  });

  it("a browser cannot make the ordinary call renew by naming a refused token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(5 * MINUTE);
    const kept = await renewedToken(jar.headers());
    const before = keycloak.refreshes;
    const response = await authModule.auth.handler(
      new Request(
        `${APP_URL}/api/auth/get-access-token?provider=keycloak&refusedToken=${kept}`,
        {
          method: "POST",
          headers: jar.headers({ "content-type": "application/json", origin: APP_URL }),
          body: JSON.stringify({ useAccountCookie: true }),
        },
      ),
    );
    expect((await response.json()).accessToken).toBe(kept);
    expect(keycloak.refreshes).toBe(before);
  });

  it("a failed follow-up renewal keeps the result it started from", async () => {
    const jar = await signedIn();
    const first = await renewedToken(jar.headers());
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];
    await expect(renewedToken(jar.headers(), first)).rejects.toMatchObject({
      body: { code: "FAILED_TO_REFRESH_ACCESS_TOKEN" },
    });
    keycloak.failRefresh = null;
    expect(await renewedToken(jar.headers())).toBe(first);
    expect(await renewedToken(jar.headers(), first)).toBe(newestToken());
  });

  it("a refresh token that Keycloak does not replace is used again", async () => {
    const issue = keycloak.issued;
    const jar = await signedIn();
    keycloak.singleUseRefresh = false;
    keycloak.keepsRefreshToken = true;
    const first = await renewedToken(jar.headers());
    const second = await renewedToken(jar.headers(), first);
    expect([first, second]).toEqual([`stub-access-${issue + 2}`, `stub-access-${issue + 3}`]);
    expect(await renewedToken(jar.headers())).toBe(second);
  });

  it("a kept result is forgotten after 61 minutes", async () => {
    fakeTime();
    const jar = await signedIn();
    const headers = jar.headers();
    await renewedToken(headers);
    const before = keycloak.refreshes;
    const first = keptRenewals().at(-1);
    await vi.advanceTimersByTimeAsync(59 * MINUTE);
    await renewedToken(headers);
    expect(keycloak.refreshes).toBe(before + 1);
    expect(keptRenewals()).toContain(first);

    await vi.advanceTimersByTimeAsync(3 * MINUTE);
    expect(keptRenewals()).not.toContain(first);
  });
});

describe("a slow renewal", () => {
  it("that takes 6 seconds fails its waiters and serves the next request", async () => {
    const jar = await signedIn();
    fakeTime();
    keycloak.tokenDelay = 6 * SECOND;
    const before = keycloak.refreshes;
    const waiters = Promise.allSettled([
      authModule.renewKeycloakTokens(jar.headers()),
      authModule.renewKeycloakTokens(jar.headers()),
    ]);
    const outcomes = await runPastKeycloakTimeout(keycloak, waiters);
    expect(outcomes).toMatchObject([
      { status: "rejected", reason: { body: { code: "KEYCLOAK_TIMEOUT" } } },
      { status: "rejected", reason: { body: { code: "KEYCLOAK_TIMEOUT" } } },
    ]);

    keycloak.tokenDelay = 0;
    await vi.advanceTimersByTimeAsync(SECOND);
    await untilKeycloakSaw(before + 1);
    const token = await renewedToken(jar.headers());
    expect(token).toBe(newestToken());
    expect(keycloak.refreshes).toBe(before + 1);

    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    const later = await renewedToken(jar.headers());
    expect(later).not.toBe(token);
    expect(later).toBe(newestToken());
    expect(keycloak.refreshes).toBe(before + 2);
  });

  it("that never answers is tried again after 30 seconds", async () => {
    const jar = await signedIn();
    fakeTime();
    keycloak.tokenDelay = 60 * MINUTE;
    const before = keycloak.refreshes;
    const askAndGiveUp = () =>
      expect(
        runPastKeycloakTimeout(keycloak, authModule.renewKeycloakTokens(jar.headers())),
      ).rejects.toMatchObject({ body: { code: "KEYCLOAK_TIMEOUT" } });
    await askAndGiveUp();

    keycloak.tokenDelay = 0;
    const joined = authModule.renewKeycloakTokens(jar.headers()).catch((reason) => reason);
    await letAnswersArrive();
    await vi.advanceTimersByTimeAsync(5 * SECOND);
    expect(await joined).toMatchObject({ body: { code: "KEYCLOAK_TIMEOUT" } });
    expect(keycloak.refreshes).toBe(before);

    await vi.advanceTimersByTimeAsync(20 * SECOND);
    expect(await renewedToken(jar.headers())).toBe(newestToken());
    expect(keycloak.refreshes).toBe(before + 1);
  });

  it("that succeeds after more than 30 seconds still serves the next request", async () => {
    const jar = await signedIn();
    fakeTime();
    keycloak.tokenDelay = 40 * SECOND;
    const before = keycloak.refreshes;
    await expect(
      runPastKeycloakTimeout(keycloak, authModule.renewKeycloakTokens(jar.headers())),
    ).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(35 * SECOND);
    await untilKeycloakSaw(before + 1);
    await letAnswersArrive();
    expect(await renewedToken(jar.headers())).toBe(newestToken());
    expect(keycloak.refreshes).toBe(before + 1);
  });

  it("does not replace a newer success when it ends later", async () => {
    keycloak.singleUseRefresh = false;
    const jar = await signedIn();
    fakeTime();
    keycloak.tokenDelay = 40 * SECOND;
    const before = keycloak.refreshes;
    await expect(
      runPastKeycloakTimeout(keycloak, authModule.renewKeycloakTokens(jar.headers())),
    ).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(27 * SECOND);
    keycloak.tokenDelay = 0;
    const newer = await renewedToken(jar.headers());

    await vi.advanceTimersByTimeAsync(10 * SECOND);
    await untilKeycloakSaw(before + 2);
    await letAnswersArrive();
    expect(await renewedToken(jar.headers())).toBe(newer);
    expect(keycloak.refreshes).toBe(before + 2);
  });

  it("that fails after everyone has stopped waiting is no unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const jar = await signedIn();
    fakeTime();
    keycloak.tokenDelay = 6 * SECOND;
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];
    const before = keycloak.refreshes;
    await expect(
      runPastKeycloakTimeout(keycloak, authModule.renewKeycloakTokens(jar.headers())),
    ).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(2 * SECOND);
    await untilKeycloakSaw(before + 1);
    await letAnswersArrive();
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});

const NO_COOKIES = { rendersPage: false, setCookies: [] };

async function cookiesWrittenBy(jar: CookieJar, action: () => Promise<unknown>) {
  const { rendersPage, responseHeaders } = await runServerAction(jar, () =>
    action().catch(() => undefined),
  );
  return { rendersPage, setCookies: responseHeaders.getSetCookie().map((line) => line.split("=")[0]) };
}

const SESSION_AGES: [string, number][] = [
  ["1 minute", 1],
  ["10 minutes", 10],
  ["an idle hour", 61],
];

describe("reading the stored session", () => {
  it("gives the person, Keycloak's id of them and the token", async () => {
    const jar = await signedIn();
    const session = await authModule.readStoredSession(jar.headers());
    if (!session) throw new Error("There is no session");
    const { user, session: key, accessToken, ...rest } = session;
    expect(user).toEqual({
      id: expect.any(String),
      name: "Test User",
      email: "testuser@example.com",
    });
    expect(key === sessionKeyOf(jar)).toBe(true);
    expect(accessToken === newestToken()).toBe(true);
    expect(rest).toEqual({ subject: "keycloak-test-user", expiresAt: expect.any(Number) });
    expect(session?.expiresAt).toBeGreaterThan(Date.now());
  });

  it("gives a session without tokens when the account cookie is gone", async () => {
    const jar = await signedIn();
    dropAccountCookie(jar);
    expect(await authModule.readStoredSession(jar.headers())).toMatchObject({
      subject: null,
      accessToken: null,
      expiresAt: null,
    });
  });

  it.each(SESSION_AGES)("writes nothing after %s", async (_age, minutes) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(minutes * MINUTE);
    expect(await cookiesWrittenBy(jar, () => authModule.readStoredSession(jar.headers()))).toEqual(
      NO_COOKIES,
    );
    expect(Boolean(await authModule.readStoredSession(jar.headers()))).toBe(minutes < 60);
  });

  it("encrypts nothing, although the hour is due to be extended", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(10 * MINUTE);
    const encrypt = vi.spyOn(crypto.subtle, "encrypt");
    expect(await authModule.readStoredSession(jar.headers())).not.toBeNull();
    expect(encrypt).not.toHaveBeenCalled();
  });

  it("writes nothing with a damaged session cookie, and without a session", async () => {
    const damaged = await signedIn();
    damaged.absorb(new Headers({ "set-cookie": "better-auth.session_data=damaged" }));
    for (const jar of [damaged, createCookieJar()]) {
      expect(await authModule.readStoredSession(jar.headers())).toBeNull();
      expect(await cookiesWrittenBy(jar, () => authModule.readStoredSession(jar.headers()))).toEqual(
        NO_COOKIES,
      );
    }
  });

  it("works with secure cookie names", async () => {
    const secureUrl = "https://app.test";
    const secure = await loadAuth(keycloak, secureUrl);
    const jar = createCookieJar();
    await signIn(secure.auth, jar, secureUrl);
    expect(jar.names()).toContain("__Secure-better-auth.account_data");
    expect((await secure.readStoredSession(jar.headers()))?.accessToken).toBe(newestToken());
    vi.stubEnv("BETTER_AUTH_URL", APP_URL);
  });

  it("works with split cookies", async () => {
    keycloak.tokenPadding = 6000;
    const jar = await signedIn();
    expect(jar.names()).toContain("better-auth.account_data.1");
    expect(await storedToken(jar)).toBe(`${newestToken()}.${"x".repeat(6000)}`);
  });
});

describe("renewing writes no cookies", () => {
  it.each([1, 10])("when it succeeds or is refused, %i minutes after the sign-in", async (minutes) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(minutes * MINUTE);
    const renew = () => authModule.renewKeycloakTokens(jar.headers());
    keycloak.refuseRefresh = true;
    expect(await cookiesWrittenBy(jar, renew)).toEqual(NO_COOKIES);
    keycloak.refuseRefresh = false;
    expect(await cookiesWrittenBy(jar, renew)).toEqual(NO_COOKIES);
  });
});

describe("storing the session", () => {
  it("writes the renewed tokens and extends the hour when that is due", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(10 * MINUTE);
    await renewAndStore(jar);
    expect(await storedToken(jar)).toBe(newestToken());
    travel(59 * MINUTE);
    expect(await authModule.readStoredSession(jar.headers())).not.toBeNull();
  });

  it("writes nothing when nothing is new", async () => {
    const jar = await signedIn();
    expect(await cookiesWrittenBy(jar, () => authModule.storeSession(jar.headers(), null))).toEqual(
      NO_COOKIES,
    );
  });

  it("writes nothing when the session has run out meanwhile", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    const headers = jar.headers();
    travel(61 * MINUTE);
    expect(await cookiesWrittenBy(jar, () => authModule.storeSession(headers, renewed))).toEqual(
      NO_COOKIES,
    );
  });

  it("by a slow action that ends after a renewal elsewhere does not bring the old tokens back", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(10 * MINUTE);
    const slow = jar.headers();
    await renewAndStore(jar);
    const newest = await storedToken(jar);

    await runServerAction(jar, () => authModule.storeSession(slow, null));

    expect(await storedToken(jar)).toBe(newest);
    travel(50 * MINUTE);
    expect(await renewedToken(jar.headers())).toBe(newestToken());
  });

  it("replaces split cookies by smaller ones", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    keycloak.tokenPadding = 6000;
    const jar = await signedIn();
    keycloak.tokenPadding = 0;
    travel(10 * MINUTE);
    await renewAndStore(jar);
    expect(jar.names()).toEqual([
      "better-auth.account_data",
      "better-auth.session_data",
      "better-auth.session_token",
    ]);
    expect(await storedToken(jar)).toBe(newestToken());
  });
});

describe("an account cookie of someone else", () => {
  it("left behind by a slow action is not used for the person who signed in meanwhile", async () => {
    const jar = await mixTwoPeople(authModule, keycloak);
    const before = keycloak.refreshes;

    expect(await authModule.readStoredSession(jar.headers())).toMatchObject({
      user: { name: "Second Person" },
      subject: null,
      accessToken: null,
      expiresAt: null,
    });
    for (const fetchTokens of [
      () => authModule.renewKeycloakTokens(jar.headers()),
      () => getKeycloakTokens(authModule, jar.headers()),
    ]) {
      const error = await fetchTokens().catch((reason) => reason);
      expect(error).toMatchObject({ body: { code: "ACCOUNT_NOT_FOUND" } });
      expect(authModule.endsSession(error)).toBe(true);
    }
    expect(keycloak.refreshes).toBe(before);
  });

  it("is not stored again, and the session is not extended for it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const renewed = await authModule.renewKeycloakTokens((await signedIn()).headers());
    const jar = await mixTwoPeople(authModule, keycloak);
    travel(10 * MINUTE);
    for (const tokens of [renewed, null]) {
      expect(
        await cookiesWrittenBy(jar, () => authModule.storeSession(jar.headers(), tokens)),
      ).toEqual(NO_COOKIES);
    }
  });

  it("is not stored when nobody is signed in any more", async () => {
    const jar = await signedIn();
    const account = accountCookieIn(jar.headers());
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    await signOut(authModule.auth, jar);
    expect(jar.names()).toEqual(["better-auth.ended_sessions"]);
    jar.absorb(new Headers({ "set-cookie": account }));

    expect(
      await cookiesWrittenBy(jar, () => authModule.storeSession(jar.headers(), renewed)),
    ).toEqual(NO_COOKIES);
    expect(await authModule.readStoredSession(jar.headers())).toBeNull();
  });
});

describe("a session that was signed out", () => {
  it("is over for everyone who still has its cookies, also over HTTP", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    const late = jar.headers();
    const renewed = await authModule.renewKeycloakTokens(late);
    travel(10 * MINUTE);
    const readOverHttp = () =>
      authModule.auth.handler(
        new Request(`${APP_URL}/api/auth/get-session`, { headers: late }),
      );
    expect(await (await readOverHttp()).json()).not.toBeNull();

    await signOut(authModule.auth, jar);

    const answer = await readOverHttp();
    expect(await answer.json()).toBeNull();
    expect(answer.headers.getSetCookie()).toEqual([]);
    expect(await authModule.readStoredSession(late)).toBeNull();
    const error = await authModule.renewKeycloakTokens(late).catch((reason) => reason);
    expect(error).toMatchObject({ statusCode: 401 });
    for (const tokens of [renewed, null]) {
      expect(await cookiesWrittenBy(jar, () => authModule.storeSession(late, tokens))).toEqual(
        NO_COOKIES,
      );
    }
  });

  it("does not stand in the way of the same person signing in again", async () => {
    const jar = await signedIn();
    await signOut(authModule.auth, jar);
    await signIn(authModule.auth, jar);
    await renewAndStore(jar);
    expect(await storedToken(jar)).toBe(newestToken());
  });

  it("is remembered by a digest, once, and only while its cookies could come back", async () => {
    fakeTime();
    const jar = await signedIn();
    const late = jar.headers();
    const session = await authModule.auth.api.getSession({ headers: late });
    const before = endedSessions();
    await signOut(authModule.auth, jar);
    const [ended, ...others] = endedSessions().filter((entry) => !before.includes(entry));
    expect(others).toEqual([]);
    expect(ended).toMatch(/^[\w-]{43}$/);
    expect([session?.user.id, session?.session.id, session?.session.token]).not.toContain(ended);

    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(endedSessions()).toContain(ended);
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(endedSessions()).not.toContain(ended);
  });

  it("still loses its cookies when it cannot be read", async () => {
    const jar = await signedIn();
    const failure = new Error("The operation failed");
    vi.spyOn(crypto.subtle, "importKey")
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure);
    await signOut(authModule.auth, jar);
    expect(jar.names()).toEqual([]);
  });

  it("cannot be ended by another site", async () => {
    const jar = await signedIn();
    const response = await authModule.auth.handler(
      new Request(`${APP_URL}/api/auth/sign-out`, {
        method: "POST",
        headers: jar.headers({ "content-type": "application/json", origin: "https://other.test" }),
        body: "{}",
      }),
    );
    expect(response.status).toBe(403);
    expect(await authModule.readStoredSession(jar.headers())).not.toBeNull();
  });
});

describe("a session that has ended", () => {
  const isListOfKeys = (text: string) => /^[\w-]{43}(,[\w-]{43})*$/.test(text);

  const signedList = (list: string) => {
    const signature = createHmac("sha256", process.env.BETTER_AUTH_SECRET!).update(list);
    return encodeURIComponent(`${list}.${signature.digest("base64")}`);
  };

  const isReadable = async (headers: Headers) =>
    (await authModule.readStoredSession(headers)) !== null;

  function failSignatureKey(isAffected: () => boolean) {
    const importKey = crypto.subtle.importKey.bind(crypto.subtle) as (
      ...args: unknown[]
    ) => Promise<CryptoKey>;
    vi.spyOn(crypto.subtle, "importKey").mockImplementation(async (...args: unknown[]) => {
      const { name, hash } = args[2] as { name?: string; hash?: string };
      if (name === "HMAC" && hash === "SHA-256" && isAffected()) {
        throw new Error("The operation failed");
      }
      return importKey(...args);
    });
  }

  function spoilNamingTheOldSession() {
    let isNewSessionSigned = false;
    spoilSignature((text) => {
      isNewSessionSigned ||= /^[A-Za-z0-9]{32}$/.test(text);
      return false;
    });
    failSignatureKey(() => isNewSessionSigned);
  }

  function expectNotNoted(log: { mock: { calls: unknown[][] } }) {
    expect(log.mock.calls).toEqual([["[auth] Ended session not noted:", "Error"]]);
  }

  describe.each([
    ["damaged", (jar: CookieJar) => setCookie(jar, "session_data", "damaged")],
    ["missing", (jar: CookieJar) => dropCookie(jar, "session_data")],
  ])("and cannot be read, because its data is %s", (_what, spoil) => {
    it.each([
      ["a sign-out", signOut],
      ["a sign-in over it", signIn],
    ])("is remembered after %s", async (_way, end) => {
      const jar = await signedIn();
      const copy = jar.headers();
      expect(await isReadable(copy)).toBe(true);
      spoil(jar);

      await end(authModule.auth, jar);

      expect(await isReadable(copy)).toBe(false);
    });
  });

  it("the state cookie of a sign-in in progress survives the browser's own session read", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(61 * MINUTE);
    const url = await startSignIn(authModule.auth, jar);

    const read = await readSessionOverHttp(authModule.auth, jar.headers());
    jar.absorb(read.headers);
    const callback = await finishSignIn(authModule.auth, jar, url);

    expect(await read.json()).toBeNull();
    expect(callback.headers.get("location")).toBe(`${APP_URL}/en`);
    expect(await isReadable(jar.headers())).toBe(true);
  });

  it.each([
    ["a late store answer after Sign Out reads as signed out in a new process", signOut],
    ["a session that a sign-in replaced reads as signed out in a new process", signIn],
  ])("%s", async (_title, end) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(10 * MINUTE);
    const late = await authModule.auth.api.store({
      headers: jar.headers(),
      body: { renewed: await authModule.renewKeycloakTokens(jar.headers()) },
      returnHeaders: true,
    });
    await end(authModule.auth, jar);
    jar.absorb(late.headers);

    authModule = await startNewProcess(keycloak);

    expect(await isReadable(jar.headers())).toBe(false);
    dropCookie(jar, "ended_sessions");
    expect(await isReadable(jar.headers())).toBe(true);
  });

  it("a new sign-in is not affected by the entry of the old session", async () => {
    const jar = await signedIn();
    await signOut(authModule.auth, jar);
    await signIn(authModule.auth, jar);

    authModule = await startNewProcess(keycloak);

    expect(endsIn(jar).length).toBe(1);
    expect(await isReadable(jar.headers())).toBe(true);
  });

  describe("in the cookie ended_sessions", () => {
    it("Sign Out and a sign-in over a session each write the key of the session they end", async () => {
      const jar = await signedIn();
      const first = sessionKeyOf(jar);
      await signIn(authModule.auth, jar);
      expect(hasEnds(jar, [first])).toBe(true);

      const second = sessionKeyOf(jar);
      await signOut(authModule.auth, jar);
      expect(hasEnds(jar, [second, first])).toBe(true);
    });

    it("the sixth entry pushes out the oldest", async () => {
      const jar = await signedIn();
      const keys: string[] = [];
      for (let round = 0; round < 6; round++) {
        keys.unshift(sessionKeyOf(jar));
        await signIn(authModule.auth, jar);
      }
      expect(new Set(keys).size).toBe(6);
      expect(hasEnds(jar, keys.slice(0, 5))).toBe(true);
    });

    it("lasts 61 minutes and holds neither token nor id", async () => {
      const jar = await signedIn();
      const open = await authModule.auth.api.getSession({ headers: jar.headers() });
      const answer = await signOut(authModule.auth, jar);

      const attributes = answer.headers
        .getSetCookie()
        .find((cookie) => cookie.startsWith("better-auth.ended_sessions="))
        ?.split("; ")
        .slice(1);
      expect(attributes).toEqual(["Max-Age=3660", "Path=/", "HttpOnly", "SameSite=Lax"]);
      const text = decodeURIComponent(cookieValue(jar, "ended_sessions"));
      const secrets = [open?.session.token, open?.session.id, open?.user.id];
      for (const secret of [...secrets, KEYCLOAK_STUB_PROFILE.sub]) {
        expect(Boolean(secret) && !text.includes(secret!)).toBe(true);
      }
    });

    it("a forged or damaged one ends nothing", async () => {
      const jar = await signedIn();
      const list = [sessionKeyOf(jar), sessionKeyOf(await signedIn())].join();
      const forged = encodeURIComponent(`${list}.${"A".repeat(43)}=`);
      for (const value of [forged, `${list}.cut-off`]) {
        setCookie(jar, "ended_sessions", value);
        expect(endsIn(jar).length).toBe(2);
        expect(await isReadable(jar.headers())).toBe(true);
      }
    });

    it("what is no key is not carried along", async () => {
      const jar = await signedIn();
      const borrowed = cookieValue(jar, "session_token");
      const other = sessionKeyOf(await signedIn());
      for (const [value, kept] of [
        [borrowed, []],
        [signedList(`${other},rubbish`), [other]],
      ] as const) {
        setCookie(jar, "ended_sessions", value);
        const replaced = sessionKeyOf(jar);
        await signIn(authModule.auth, jar);
        expect(hasEnds(jar, [replaced, ...kept])).toBe(true);
      }
    });

    it("is not written by a read, an action or store", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await signedIn();
      const renewed = await authModule.renewKeycloakTokens(jar.headers());
      travel(10 * MINUTE);
      const works = [
        () => authModule.readStoredSession(jar.headers()),
        () => authModule.renewKeycloakTokens(jar.headers()),
        () => authModule.storeSession(jar.headers(), renewed),
      ];
      const written = [];
      for (const work of works) written.push((await cookiesWrittenBy(jar, work)).setCookies);

      expect(written.flat()).not.toContain("better-auth.ended_sessions");
      expect(written.map((names) => names.length > 0)).toEqual([false, false, true]);
    });
  });

  it("is remembered without a cookie when it was refused", async () => {
    const jar = await signedIn();

    const { headers } = await authModule.auth.api.end({
      headers: jar.headers(),
      returnHeaders: true,
    });

    expect(headers.getSetCookie()).toEqual([]);
    expect(await isReadable(jar.headers())).toBe(false);
  });

  it("a fault while naming the old session leaves the sign-in working", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const jar = await signedIn();
    const url = await startSignIn(authModule.auth, jar);
    spoilNamingTheOldSession();

    const callback = await finishSignIn(authModule.auth, jar, url);

    expect(callback.headers.get("location")).toBe(`${APP_URL}/en`);
    expectNotNoted(log);
    vi.restoreAllMocks();
    expect(await isReadable(jar.headers())).toBe(true);
    expect(hasEnds(jar, [])).toBe(true);
  });

  it("a list that cannot be written leaves the sign-in working, and the old session is still ended", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const jar = await signedIn();
    const old = jar.headers();
    spoilSignature(isListOfKeys);

    const { callback } = await signIn(authModule.auth, jar);

    expect(callback.headers.get("location")).toBe(`${APP_URL}/en`);
    expectNotNoted(log);
    expect(await isReadable(jar.headers())).toBe(true);
    expect(await isReadable(old)).toBe(false);
  });

  it("a list that cannot be written leaves Sign Out working", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const jar = await signedIn();
    const old = jar.headers();
    spoilSignature(isListOfKeys);

    const answer = await signOut(authModule.auth, jar);

    expect(answer.status).toBe(200);
    expectNotNoted(log);
    expect(jar.names()).toEqual([]);
    expect(await isReadable(old)).toBe(false);
  });

  it("get-session still answers 500 when the session cannot be checked", async () => {
    const jar = await signedIn();
    breakCrypto("importKey");

    const answer = await readSessionOverHttp(authModule.auth, jar.headers());

    expect(answer.status).toBe(500);
    expect(await answer.json()).toMatchObject({ code: "FAILED_TO_GET_SESSION" });
    expect(answer.headers.getSetCookie().length).toBe(0);
  });

  it("a session is neither open nor over when the list of ended ones cannot be checked", async () => {
    const jar = await signedIn();
    await signIn(authModule.auth, jar);
    const breakSecondCheck = () => {
      let checks = 0;
      failSignatureKey(() => ++checks === 2);
    };

    breakSecondCheck();
    await expect(authModule.readStoredSession(jar.headers())).rejects.toThrow();
    vi.restoreAllMocks();
    breakSecondCheck();
    const answer = await readSessionOverHttp(authModule.auth, jar.headers());

    expect(answer.status).toBe(500);
  });
});

describe("an endpoint that throws writes nothing", () => {
  it("when the session cannot be checked, which does not end it", async () => {
    const jar = await signedIn();
    const fault = breakCrypto("importKey");
    const read = () => authModule.readStoredSession(jar.headers());
    const renew = () => authModule.renewKeycloakTokens(jar.headers());
    for (const work of [read, renew]) {
      const error = await work().catch((reason) => reason);
      expect(error).toMatchObject({ statusCode: 500 });
      expect(authModule.endsSession(error)).toBe(false);
      expect(await cookiesWrittenBy(jar, work)).toEqual(NO_COOKIES);
    }
    fault.mockRestore();
    expect(await storedToken(jar)).toBe(newestToken());
  });

  it("when reading", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(10 * MINUTE);
    broken.read = true;
    const read = () => authModule.readStoredSession(jar.headers());
    await expect(read()).rejects.toThrow();
    expect(await cookiesWrittenBy(jar, read)).toEqual(NO_COOKIES);
  });

  it("when storing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedIn();
    travel(10 * MINUTE);
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    broken.write = true;
    const store = () => authModule.storeSession(jar.headers(), renewed);
    await expect(store()).rejects.toThrow();
    expect(await cookiesWrittenBy(jar, store)).toEqual(NO_COOKIES);
  });
});

it("the new endpoints cannot be reached over HTTP", async () => {
  const jar = await signedIn();
  const requests = ["/read-stored", "/readStored", "/store", "/end", "/has-ended", "/hasEnded"].flatMap((path) =>
    ["GET", "POST"].map((method) =>
      authModule.auth.handler(
        new Request(`${APP_URL}/api/auth${path}`, {
          method,
          headers: jar.headers({ "content-type": "application/json", origin: APP_URL }),
          body: method === "POST" ? JSON.stringify({ renewed: null }) : undefined,
        }),
      ),
    ),
  );
  const statuses = (await Promise.all(requests)).map((response) => response.status);
  expect(statuses).toEqual(Array(12).fill(404));
});
