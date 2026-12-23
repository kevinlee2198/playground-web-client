// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { APIError } from "better-auth/api";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import {
  createSignedInJar,
  dropAccountCookie,
  hasEnds,
  loadAuth,
  MINUTE,
  REFRESH_OUTAGES,
  resetKeycloak,
  runPastKeycloakTimeout,
  sessionKeyOf,
  travel,
  type AuthModule,
  type CookieJar,
} from "../../helpers/keycloak-auth";
import { runServerAction } from "../../helpers/next-request";

const ME = {
  id: "user-1",
  username: "testuser",
  firstName: "Test",
  lastName: "User",
  displayName: "Test User",
  email: "testuser@example.com",
};
const NOT_SIGNED_IN = meFailure("FORBIDDEN");
const realFetch = globalThis.fetch;

let answerMe: (() => Response) | null = null;
let keycloak: KeycloakStub;
let authModule: AuthModule;
let restoreTokenCall = () => {};

function meFailure(classification: string, path: string[] = ["me"]) {
  return {
    data: null,
    errors: [{ message: "Refused", path, extensions: { classification } }],
  };
}

function signedInJar() {
  return createSignedInJar(authModule.auth);
}

function failTokenCall(error: Error) {
  const tokenCall = vi
    .spyOn(authModule.auth.api, "refreshToken")
    .mockRejectedValueOnce(error);
  restoreTokenCall = () => tokenCall.mockRestore();
}

function failEncryptionAfterRefresh() {
  const refreshesBefore = keycloak.refreshes;
  const encrypt = crypto.subtle.encrypt.bind(crypto.subtle);
  const spy = vi.spyOn(crypto.subtle, "encrypt").mockImplementation(async (...args) => {
    if (keycloak.refreshes === refreshesBefore) return encrypt(...args);
    spy.mockRestore();
    throw new Error("encryption failed");
  });
}

const SESSION_ENDS: [string, (jar: CookieJar) => void][] = [
  ["Keycloak refuses the refresh token", () => (keycloak.refuseRefresh = true)],
  ["the account cookie is gone", dropAccountCookie],
  ["the session ended in the meantime", () => failTokenCall(new APIError("UNAUTHORIZED"))],
  ["an hour has passed without activity", () => travel(60 * MINUTE)],
];

const SESSION_STAYS: [string, () => void][] = [
  ["storing the refreshed tokens fails", failEncryptionAfterRefresh],
  ["the auth server code fails", () => failTokenCall(new APIError("INTERNAL_SERVER_ERROR"))],
  ["the token call fails for an unknown reason", () => failTokenCall(new Error("unknown"))],
];

type Actions = typeof import("@/components/auth/actions");

async function act<T>(jar: CookieJar, choose: (actions: Actions) => () => Promise<T>) {
  const action = choose(await import("@/components/auth/actions"));
  const { result, rendersPage, responseHeaders } = await runServerAction(jar, () =>
    action().then(
      (value) => ({ value, error: null }),
      (error: unknown) => ({ value: null, error }),
    ),
  );
  return { ...result, rendersPage, setCookies: responseHeaders.getSetCookie() };
}

const token = (jar: CookieJar) => act(jar, ({ getAccessToken }) => getAccessToken);
const currentUser = (jar: CookieJar) => act(jar, ({ fetchCurrentUser }) => fetchCurrentUser);
const logout = (jar: CookieJar) => act(jar, ({ getKeycloakLogoutUrl }) => getKeycloakLogoutUrl);

const NOTHING_WRITTEN = { rendersPage: false, setCookies: [] };
const SIGNED_IN = { value: { status: "authenticated", user: ME } };
const SIGNED_OUT = { value: { status: "unauthenticated" }, ...NOTHING_WRITTEN };
const FAILED = { value: { status: "error" } };
const NO_TOKEN = { value: null, error: null, ...NOTHING_WRITTEN };
const TOKEN_FAILED = { error: expect.any(Error), ...NOTHING_WRITTEN };

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    if (!request.url.startsWith("http://backend.test/")) return realFetch(input, init);
    const signedIn =
      request.headers.get("authorization")?.startsWith("Bearer stub-access-") ?? false;
    if (answerMe) return answerMe();
    return Response.json(signedIn ? { data: { me: ME } } : NOT_SIGNED_IN);
  });
});

afterEach(() => {
  answerMe = null;
  restoreTokenCall();
  vi.useRealTimers();
  resetKeycloak(keycloak);
});

afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("getAccessToken", () => {
  it("gives the WebSocket client the Keycloak access token and its expiry", async () => {
    const { value } = await token(await signedInJar());

    expect(value?.token).toBe(`stub-access-${keycloak.issued}`);
    expect(value?.expiresAt).toBeGreaterThan(Date.now());
  });

  it.each([1, 10])(
    "a refused token for a socket writes no cookie, with a session of %i minutes",
    async (minutes) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await signedInJar();
      travel(6 * MINUTE);
      await runServerAction(jar, () => authModule.storeSession(jar.headers(), null));
      travel(minutes * MINUTE);
      keycloak.refuseRefresh = true;

      expect(await token(jar)).toMatchObject(NO_TOKEN);
    },
  );

  it.each(SESSION_ENDS)("gives no token and writes no cookie when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(5 * MINUTE);
    arrange(jar);

    expect(await token(jar)).toMatchObject(NO_TOKEN);
  });

  it.each(SESSION_STAYS)("fails and keeps the session when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(5 * MINUTE);
    arrange();

    expect(await token(jar)).toMatchObject(TOKEN_FAILED);
    expect((await token(jar)).value?.token).toBe(`stub-access-${keycloak.issued}`);
  });

  it.each(REFRESH_OUTAGES)(
    "fails and keeps the session when the refresh ends in %s",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await signedInJar();
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);

      expect(await token(jar)).toMatchObject(TOKEN_FAILED);

      keycloak.failRefresh = null;
      expect((await token(jar)).value?.token).toBe(`stub-access-${keycloak.issued}`);
    },
  );

  it("fails and keeps the session when Keycloak does not answer", async () => {
    const jar = await signedInJar();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    expect(await runPastKeycloakTimeout(keycloak, token(jar))).toMatchObject(TOKEN_FAILED);
  });

  it("saves refreshed Keycloak tokens in the browser's cookies", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(6 * MINUTE);
    const refreshesBefore = keycloak.refreshes;

    const { value } = await token(jar);

    expect(value?.token).toBe(`stub-access-${keycloak.issued}`);
    expect((await authModule.readStoredSession(jar.headers()))?.accessToken).toBe(value?.token);
    expect(keycloak.refreshes).toBe(refreshesBefore + 1);
  });
});

describe("the Sign Out button still ends the session", () => {
  it("passes the ID token to Keycloak and signs out of the app", async () => {
    const jar = await signedInJar();

    const logoutUrl = new URL((await logout(jar)).value!);

    expect(logoutUrl.searchParams.get("id_token_hint")).toBe(keycloak.lastIdToken);
    expect(jar.names()).toEqual(["better-auth.ended_sessions"]);
  });

  it("writes the key of the session it ends into the cookie ended_sessions", async () => {
    const jar = await signedInJar();
    const ended = sessionKeyOf(jar);

    await logout(jar);

    expect(hasEnds(jar, [ended])).toBe(true);
  });

  it("also when the renewal is refused", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(5 * MINUTE);
    keycloak.refuseRefresh = true;

    const logoutUrl = new URL((await logout(jar)).value!);

    expect(logoutUrl.pathname).toContain("/protocol/openid-connect/logout");
    expect(jar.names()).toEqual(["better-auth.ended_sessions"]);
  });
});

describe("fetchCurrentUser", () => {
  it.each(SESSION_STAYS)("reports an error and keeps the session when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(5 * MINUTE);
    arrange();

    expect(await currentUser(jar)).toMatchObject({ ...FAILED, ...NOTHING_WRITTEN });
    expect(await currentUser(jar)).toMatchObject(SIGNED_IN);
  });

  it.each(SESSION_ENDS)(
    "the current user of a refused session is unauthenticated, and no cookie is written, when %s",
    async (_why, arrange) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await signedInJar();
      travel(5 * MINUTE);
      arrange(jar);

      expect(await currentUser(jar)).toMatchObject(SIGNED_OUT);
    },
  );

  it("returns the person and keeps the session when the backend answers", async () => {
    expect(await currentUser(await signedInJar())).toMatchObject(SIGNED_IN);
  });

  it.each([
    ["an UNAUTHORIZED error on me", () => Response.json(meFailure("UNAUTHORIZED"))],
    ["a FORBIDDEN error on me", () => Response.json(meFailure("FORBIDDEN"))],
  ])("finds nobody signed in on %s, and writes no cookie", async (_answer, respond) => {
    answerMe = respond;

    expect(await currentUser(await signedInJar())).toMatchObject(SIGNED_OUT);
  });

  it("reports an error on HTTP 401, and writes no cookie", async () => {
    answerMe = () => new Response(null, { status: 401 });

    expect(await currentUser(await signedInJar())).toMatchObject({ ...FAILED, ...NOTHING_WRITTEN });
  });

  it.each([
    ["an internal error on me", () => Response.json(meFailure("INTERNAL_ERROR"))],
    ["a NOT_FOUND error on me", () => Response.json(meFailure("NOT_FOUND"))],
    [
      "a FORBIDDEN error on a field of me",
      () => Response.json(meFailure("FORBIDDEN", ["me", "email"])),
    ],
    [
      "an error without a path or a classification",
      () => Response.json({ data: null, errors: [{ message: "Refused" }] }),
    ],
    ["a null me without errors", () => Response.json({ data: { me: null } })],
    ["HTTP 403", () => new Response(null, { status: 403 })],
    ["HTTP 500", () => new Response(null, { status: 500 })],
    ["an answer that is not JSON", () => new Response("<html>")],
    [
      "a network failure",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("reports an error and keeps the session on %s", async (_answer, respond) => {
    const jar = await signedInJar();
    const names = jar.names();
    answerMe = respond;

    expect(await currentUser(jar)).toMatchObject(FAILED);
    expect(jar.names()).toEqual(names);
  });
});

describe("fetchCurrentUser when the refresh fails without a refusal", () => {
  it.each(REFRESH_OUTAGES)(
    "reports an error on %s and finds the person again once Keycloak recovers",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await signedInJar();
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);

      expect(await currentUser(jar)).toMatchObject({ ...FAILED, ...NOTHING_WRITTEN });

      keycloak.failRefresh = null;
      expect(await currentUser(jar)).toMatchObject(SIGNED_IN);
    },
  );
});

describe("fetchCurrentUser when Keycloak does not answer", () => {
  it("reports an error the person can retry and keeps them signed in", async () => {
    const jar = await signedInJar();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    expect(await runPastKeycloakTimeout(keycloak, currentUser(jar))).toMatchObject({
      ...FAILED,
      ...NOTHING_WRITTEN,
    });
  });
});

describe("fetchCurrentUser when Keycloak was down while the server started", () => {
  let jar: CookieJar;

  beforeAll(async () => {
    jar = await signedInJar();
    keycloak.available = false;
    authModule = await loadAuth(keycloak);
  });

  it("keeps the person signed in during the outage and finds them again once Keycloak is back", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    travel(5 * MINUTE);

    expect(await currentUser(jar)).toMatchObject({ ...FAILED, ...NOTHING_WRITTEN });

    keycloak.available = true;
    expect(await currentUser(jar)).toMatchObject(SIGNED_IN);
  });
});
