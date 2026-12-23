// @vitest-environment node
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
  runPastKeycloakTimeout,
  signIn,
  travel,
  type AuthModule,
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
  it("signs the person out when Keycloak refuses the refresh token", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signedInJar();
    keycloak.refuseRefresh = true;
    travel(5 * MINUTE);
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

describe("fetchCurrentUser when Keycloak does not answer", () => {
  it("reports an error the person can retry and keeps them signed in", async () => {
    await signedInJar();
    const { fetchCurrentUser } = await loadActions();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    expect(await runPastKeycloakTimeout(fetchCurrentUser())).toEqual({ status: "error" });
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
