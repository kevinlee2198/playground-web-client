// @vitest-environment node
import { APIError } from "better-auth/api";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import {
  createCookieJar,
  loadAuth,
  MINUTE,
  REFRESH_OUTAGES,
  runPastKeycloakTimeout,
  signIn,
  travel,
  type AuthModule,
  type CookieJar,
} from "../../helpers/keycloak-auth";

const { mockHeaders, mockCookies } = vi.hoisted(() => ({
  mockHeaders: vi.fn(),
  mockCookies: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: mockHeaders, cookies: mockCookies }));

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
let signOut: MockInstance<AuthModule["auth"]["api"]["signOut"]>;

function meFailure(classification: string, path: string[] = ["me"]) {
  return {
    data: null,
    errors: [{ message: "Refused", path, extensions: { classification } }],
  };
}

async function signedInJar() {
  const jar = createCookieJar();
  await signIn(authModule.auth, jar);
  mockHeaders.mockImplementation(async () => jar.headers());
  mockCookies.mockImplementation(async () => ({
    set: (name: string, value: string, options: { maxAge?: number }) =>
      jar.absorb(
        new Headers({
          "set-cookie": `${name}=${value}${options.maxAge === undefined ? "" : `; Max-Age=${options.maxAge}`}`,
        }),
      ),
  }));
  return jar;
}

function failTokenCall(error: Error) {
  vi.spyOn(authModule.auth.api, "getAccessToken").mockRejectedValueOnce(error);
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
  [
    "the account cookie is gone",
    (jar) =>
      jar.absorb(new Headers({ "set-cookie": "better-auth.account_data=; Max-Age=0" })),
  ],
  ["the session ended in the meantime", () => failTokenCall(new APIError("UNAUTHORIZED"))],
];

const SESSION_STAYS: [string, () => void][] = [
  ["storing the refreshed tokens fails", failEncryptionAfterRefresh],
  ["the auth server code fails", () => failTokenCall(new APIError("INTERNAL_SERVER_ERROR"))],
  ["the token call fails for an unknown reason", () => failTokenCall(new Error("unknown"))],
];

function loadActions() {
  return import("@/components/auth/actions");
}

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

beforeEach(() => {
  signOut = vi.spyOn(authModule.auth.api, "signOut");
});

afterEach(() => {
  answerMe = null;
  signOut.mockRestore();
  vi.useRealTimers();
  keycloak.available = true;
  keycloak.refuseRefresh = false;
  keycloak.failRefresh = null;
  keycloak.tokenDelay = 0;
});

afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("getAccessToken", () => {
  it("gives the WebSocket client the Keycloak access token and its expiry", async () => {
    await signedInJar();
    const { getAccessToken } = await loadActions();

    const tokenInfo = await getAccessToken();

    expect(tokenInfo?.token).toBe(`stub-access-${keycloak.issued}`);
    expect(tokenInfo?.expiresAt).toBeGreaterThan(Date.now());
  });

  it.each(SESSION_ENDS)("gives no token and signs the person out when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(5 * MINUTE);
    arrange(jar);
    const { getAccessToken } = await loadActions();

    expect(await getAccessToken()).toBeNull();
    expect(signOut).toHaveBeenCalledOnce();
  });

  it.each(SESSION_STAYS)("fails and keeps the session when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signedInJar();
    travel(5 * MINUTE);
    arrange();
    const { getAccessToken } = await loadActions();

    await expect(getAccessToken()).rejects.toThrow();
    expect(signOut).not.toHaveBeenCalled();
    expect((await getAccessToken())?.token).toBe(`stub-access-${keycloak.issued}`);
  });

  it.each(REFRESH_OUTAGES)(
    "fails and keeps the session when the refresh ends in %s",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      await signedInJar();
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);
      const { getAccessToken } = await loadActions();

      await expect(getAccessToken()).rejects.toMatchObject({
        body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
      });
      expect(signOut).not.toHaveBeenCalled();

      keycloak.failRefresh = null;
      expect((await getAccessToken())?.token).toBe(`stub-access-${keycloak.issued}`);
    },
  );

  it("fails and keeps the session when Keycloak does not answer", async () => {
    await signedInJar();
    const { getAccessToken } = await loadActions();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    await expect(runPastKeycloakTimeout(keycloak, getAccessToken())).rejects.toMatchObject({
      body: { code: "KEYCLOAK_TIMEOUT" },
    });
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("a server action", () => {
  it("saves refreshed Keycloak tokens in the browser's cookies", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signedInJar();
    travel(6 * MINUTE);
    const { getAccessToken } = await loadActions();
    const refreshesBefore = keycloak.refreshes;

    const first = await getAccessToken();
    const second = await getAccessToken();

    expect(keycloak.refreshes).toBe(refreshesBefore + 1);
    expect(second?.token).toBe(first?.token);
  });
});

describe("getKeycloakLogoutUrl", () => {
  it("passes the ID token to Keycloak and signs out of the app", async () => {
    await signedInJar();
    const { getKeycloakLogoutUrl } = await loadActions();

    const logoutUrl = new URL(await getKeycloakLogoutUrl());

    expect(logoutUrl.searchParams.get("id_token_hint")).toBe(keycloak.lastIdToken);
    expect(signOut).toHaveBeenCalledOnce();
  });
});

describe("fetchCurrentUser", () => {
  it.each(SESSION_STAYS)("reports an error and keeps the session when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signedInJar();
    travel(5 * MINUTE);
    arrange();
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "error" });
    expect(signOut).not.toHaveBeenCalled();
    expect(await fetchCurrentUser()).toEqual({ status: "authenticated", user: ME });
  });

  it.each(SESSION_ENDS)("signs the person out when %s", async (_why, arrange) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    travel(5 * MINUTE);
    arrange(jar);
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "unauthenticated" });
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("returns the person and keeps the session when the backend answers", async () => {
    await signedInJar();
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "authenticated", user: ME });
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each([
    ["HTTP 401", () => new Response(null, { status: 401 })],
    ["an UNAUTHORIZED error on me", () => Response.json(meFailure("UNAUTHORIZED"))],
    ["a FORBIDDEN error on me", () => Response.json(meFailure("FORBIDDEN"))],
  ])("signs the person out on %s", async (_answer, respond) => {
    await signedInJar();
    answerMe = respond;
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "unauthenticated" });
    expect(signOut).toHaveBeenCalledOnce();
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
    await signedInJar();
    answerMe = respond;
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "error" });
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each([
    ["HTTP 401", () => new Response(null, { status: 401 })],
    ["a FORBIDDEN error on me", () => Response.json(meFailure("FORBIDDEN"))],
  ])("reports an error when signing out fails after %s", async (_answer, respond) => {
    await signedInJar();
    answerMe = respond;
    signOut.mockRejectedValue(new Error("sign-out failed"));
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "error" });
  });
});

describe("fetchCurrentUser when the refresh fails without a refusal", () => {
  it.each(REFRESH_OUTAGES)(
    "reports an error on %s and finds the person again once Keycloak recovers",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      await signedInJar();
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);
      const { fetchCurrentUser } = await loadActions();

      expect(await fetchCurrentUser()).toEqual({ status: "error" });
      expect(signOut).not.toHaveBeenCalled();

      keycloak.failRefresh = null;
      expect(await fetchCurrentUser()).toEqual({ status: "authenticated", user: ME });
    },
  );
});

describe("fetchCurrentUser when Keycloak does not answer", () => {
  it("reports an error the person can retry and keeps them signed in", async () => {
    await signedInJar();
    const { fetchCurrentUser } = await loadActions();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    expect(await runPastKeycloakTimeout(keycloak, fetchCurrentUser())).toEqual({ status: "error" });
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("fetchCurrentUser when Keycloak was down while the server started", () => {
  beforeAll(async () => {
    await signedInJar();
    keycloak.available = false;
    authModule = await loadAuth(keycloak);
  });

  it("keeps the person signed in during the outage and finds them again once Keycloak is back", async () => {
    const { fetchCurrentUser } = await loadActions();

    expect(await fetchCurrentUser()).toEqual({ status: "error" });
    expect(signOut).not.toHaveBeenCalled();

    keycloak.available = true;
    expect(await fetchCurrentUser()).toEqual({ status: "authenticated", user: ME });
  });
});
