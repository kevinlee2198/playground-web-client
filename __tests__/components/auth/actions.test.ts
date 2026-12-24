// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { APIError } from "better-auth/api";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import {
  createSignedInJar,
  dropAccountCookie,
  loadAuth,
  MINUTE,
  REFRESH_OUTAGES,
  resetKeycloak,
  runPastKeycloakTimeout,
  travel,
  type AuthModule,
  type CookieJar,
} from "../../helpers/keycloak-auth";
import { runServerAction } from "../../helpers/next-request";

let keycloak: KeycloakStub;
let authModule: AuthModule;
let restoreTokenCall = () => {};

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

async function token(jar: CookieJar) {
  const { getAccessToken } = await import("@/components/auth/actions");
  const { result, rendersPage, responseHeaders } = await runServerAction(jar, () =>
    getAccessToken().then(
      (value) => ({ value, error: null }),
      (error: unknown) => ({ value: null, error }),
    ),
  );
  return { ...result, rendersPage, setCookies: responseHeaders.getSetCookie() };
}

const NOTHING_WRITTEN = { rendersPage: false, setCookies: [] };
const NO_TOKEN = { value: null, error: null, ...NOTHING_WRITTEN };
const TOKEN_FAILED = { error: expect.any(Error), ...NOTHING_WRITTEN };

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
});

afterEach(() => {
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

describe("getAccessToken when Keycloak was down while the server started", () => {
  let jar: CookieJar;

  beforeAll(async () => {
    jar = await signedInJar();
    keycloak.available = false;
    authModule = await loadAuth(keycloak);
  });

  it("keeps the person signed in during the outage and finds them again once Keycloak is back", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    travel(5 * MINUTE);

    expect(await token(jar)).toMatchObject(TOKEN_FAILED);

    keycloak.available = true;
    expect((await token(jar)).value?.token).toBe(`stub-access-${keycloak.issued}`);
  });
});
