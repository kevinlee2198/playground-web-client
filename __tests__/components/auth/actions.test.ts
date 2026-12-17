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
const realFetch = globalThis.fetch;

let keycloak: KeycloakStub;
let authModule: AuthModule;
let signOut: MockInstance<AuthModule["auth"]["api"]["signOut"]>;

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
    const signedIn = request.headers.get("authorization")?.startsWith("Bearer stub-access-");
    return Response.json({ data: { me: signedIn ? ME : null } });
  });
});

beforeEach(() => {
  signOut = vi.spyOn(authModule.auth.api, "signOut");
});

afterEach(() => {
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
