// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startKeycloakStub, type KeycloakStub } from "../../tests/fixtures/keycloak-stub";
import {
  createSignedInJar,
  loadAuth,
  MINUTE,
  REFRESH_OUTAGES,
  resetKeycloak,
  runPastKeycloakTimeout,
  travel,
  createCookieJar,
  type AuthModule,
  type CookieJar,
} from "../helpers/keycloak-auth";
import { runServerAction } from "../helpers/next-request";

const UNAVAILABLE = new Error("GraphQL request failed: unavailable");
const backendAuthorizations: (string | null)[] = [];
let backendAnswer: object;
const realFetch = globalThis.fetch;

let keycloak: KeycloakStub;
let authModule: AuthModule;

function signedInJar() {
  return createSignedInJar(authModule.auth);
}

async function queryMe(jar: CookieJar) {
  const { authQuery } = await import("@/lib/graphql-request");
  const { result } = await runServerAction(jar, () =>
    authQuery({ me: { id: true } }).catch((error: unknown) => error),
  );
  return result;
}

async function signedOutError() {
  return (await import("@/lib/graphql/access-token")).SignedOutError;
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    if (!request.url.startsWith("http://backend.test/")) return realFetch(input, init);
    backendAuthorizations.push(request.headers.get("authorization"));
    return Response.json(backendAnswer);
  });
});

beforeEach(() => {
  backendAnswer = { data: { me: null } };
});

afterEach(() => {
  vi.useRealTimers();
  resetKeycloak(keycloak);
  backendAuthorizations.length = 0;
});

afterAll(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await keycloak.close();
});

describe("authQuery", () => {
  it("sends the Keycloak access token from the account cookie", async () => {
    await queryMe(await signedInJar());

    expect(backendAuthorizations).toEqual([`Bearer stub-access-${keycloak.issued}`]);
  });

  it("sends nothing once Keycloak refuses the refresh", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const jar = await signedInJar();
    keycloak.refuseRefresh = true;
    travel(5 * MINUTE);

    expect(await queryMe(jar)).toBeInstanceOf(await signedOutError());
    expect(backendAuthorizations).toEqual([]);
  });
});

describe("an answer with errors", () => {
  it("logs only the kinds of the errors, once", async () => {
    const errors = [
      { message: "User 42 may not read this", extensions: { classification: "FORBIDDEN" } },
      { message: "Token abc is broken" },
    ];
    backendAnswer = { data: { me: null }, errors };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await queryMe(createCookieJar());
    const logged = log.mock.calls;
    log.mockRestore();

    expect(result).toEqual({ data: { me: null }, errors });
    expect(logged).toEqual([["GraphQL errors:", ["FORBIDDEN", "INTERNAL_ERROR"]]]);
  });
});

describe("without a session", () => {
  it("a read is sent without a token", async () => {
    await queryMe(createCookieJar());

    expect(backendAuthorizations).toEqual([null]);
  });

  it("a mutation is not sent", async () => {
    const { authMutate } = await import("@/lib/graphql-request");
    const { result } = await runServerAction(createCookieJar(), () =>
      authMutate({ leave: true }).catch((error: unknown) => error),
    );

    expect(result).toBeInstanceOf(await signedOutError());
    expect(backendAuthorizations).toEqual([]);
  });
});

describe("authQuery when the refresh fails without a refusal", () => {
  it.each(REFRESH_OUTAGES)(
    "fails on %s instead of asking the backend anonymously",
    async (_answer, failRefresh) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const jar = await signedInJar();
      keycloak.failRefresh = failRefresh;
      travel(5 * MINUTE);

      expect(await queryMe(jar)).toEqual(UNAVAILABLE);
      expect(backendAuthorizations).toEqual([]);
    },
  );
});

describe("authQuery when Keycloak does not answer", () => {
  it("fails instead of asking the backend anonymously", async () => {
    const jar = await signedInJar();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = 60 * 1000;
    travel(5 * MINUTE);

    expect(await runPastKeycloakTimeout(keycloak, queryMe(jar))).toEqual(UNAVAILABLE);
    expect(backendAuthorizations).toEqual([]);
  });
});

describe("authQuery when Keycloak was down while the server started", () => {
  let jar: CookieJar;

  beforeAll(async () => {
    jar = await signedInJar();
    keycloak.available = false;
    authModule = await loadAuth(keycloak);
  });

  it("serves a stored token, fails instead of asking anonymously once it expired, then recovers", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    keycloak.available = false;
    await queryMe(jar);
    expect(backendAuthorizations).toEqual([`Bearer stub-access-${keycloak.issued}`]);

    travel(5 * MINUTE);
    expect(await queryMe(jar)).toEqual(UNAVAILABLE);
    expect(backendAuthorizations).toHaveLength(1);

    keycloak.available = true;
    await queryMe(jar);
    expect(backendAuthorizations.at(-1)).toBe(`Bearer stub-access-${keycloak.issued}`);
    expect(backendAuthorizations).toHaveLength(2);
  });
});
