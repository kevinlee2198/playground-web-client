// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../tests/fixtures/keycloak-stub";
import {
  createCookieJar,
  loadAuth,
  MINUTE,
  REFRESH_OUTAGES,
  runPastKeycloakTimeout,
  signIn,
  travel,
  type AuthModule,
} from "../helpers/keycloak-auth";

const { mockHeaders } = vi.hoisted(() => ({ mockHeaders: vi.fn() }));
vi.mock("next/headers", () => ({ headers: mockHeaders, cookies: async () => ({ set() {} }) }));

const backendAuthorizations: (string | null)[] = [];
const realFetch = globalThis.fetch;

let keycloak: KeycloakStub;
let authModule: AuthModule;

async function signedInJar() {
  const jar = createCookieJar();
  await signIn(authModule.auth, jar);
  mockHeaders.mockImplementation(async () => jar.headers());
  return jar;
}

async function queryMe() {
  const { authQuery } = await import("@/lib/graphql-request");
  return authQuery({ me: { id: true } });
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    if (!request.url.startsWith("http://backend.test/")) return realFetch(input, init);
    backendAuthorizations.push(request.headers.get("authorization"));
    return Response.json({ data: { me: null } });
  });
});

afterEach(() => {
  vi.useRealTimers();
  keycloak.available = true;
  keycloak.refuseRefresh = false;
  keycloak.failRefresh = null;
  keycloak.tokenDelay = 0;
  backendAuthorizations.length = 0;
});

afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("authQuery", () => {
  it("sends the Keycloak access token from the account cookie", async () => {
    await signedInJar();

    await queryMe();

    expect(backendAuthorizations).toEqual([`Bearer stub-access-${keycloak.issued}`]);
  });

  it("sends the request without a token once Keycloak refuses the refresh", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await signedInJar();
    keycloak.refuseRefresh = true;
    travel(5 * MINUTE);

    await queryMe();

    expect(backendAuthorizations).toEqual([null]);
  });
});

describe("authQuery when the refresh fails without a refusal", () => {
  it.each(REFRESH_OUTAGES)(
    "fails on %s instead of asking the backend anonymously",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      await signedInJar();
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);

      await expect(queryMe()).rejects.toMatchObject({
        body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
      });
      expect(backendAuthorizations).toEqual([]);
    },
  );
});

describe("authQuery when Keycloak does not answer", () => {
  it("fails instead of asking the backend anonymously", async () => {
    await signedInJar();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    await expect(runPastKeycloakTimeout(keycloak, queryMe())).rejects.toMatchObject({
      body: { code: "KEYCLOAK_TIMEOUT" },
    });
    expect(backendAuthorizations).toEqual([]);
  });
});

describe("authQuery when Keycloak was down while the server started", () => {
  beforeAll(async () => {
    await signedInJar();
    keycloak.available = false;
    authModule = await loadAuth(keycloak);
  });

  it("fails instead of asking the backend anonymously, then recovers once Keycloak is back", async () => {
    await expect(queryMe()).rejects.toMatchObject({
      body: { code: "PROVIDER_NOT_SUPPORTED" },
    });
    expect(backendAuthorizations).toEqual([]);

    keycloak.available = true;
    await queryMe();
    expect(backendAuthorizations).toEqual([`Bearer stub-access-${keycloak.issued}`]);
  });
});
