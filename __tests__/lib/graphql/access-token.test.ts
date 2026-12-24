// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { inspect, isDeepStrictEqual } from "node:util";
import { isDynamicServerError } from "next/dist/client/components/hooks-server-context";
import { cookies, headers } from "next/headers";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TokenResult, Viewer } from "@/lib/graphql/access-token";
import type { TypedDocument } from "@/lib/graphql/typed-document";
import {
  KEYCLOAK_STUB_PROFILE,
  startKeycloakStub,
  type KeycloakStub,
} from "../../../tests/fixtures/keycloak-stub";
import {
  APP_URL,
  breakCrypto,
  createCookieJar,
  createSignedInJar,
  dropAccountCookie,
  loadAuth,
  MINUTE,
  mixTwoPeople,
  readSessionOverHttp,
  REFRESH_OUTAGES,
  resetKeycloak,
  runPastKeycloakTimeout,
  sessionKeyOf,
  signIn,
  signInAsSecondPerson,
  signOut,
  travel,
  type AuthModule,
  type CookieJar,
} from "../../helpers/keycloak-auth";
import {
  runAfterAction,
  runPageRender,
  runRouteHandler,
  runServerAction,
  runStaticGeneration,
} from "../../helpers/next-request";

const MeDocument = "query Me{me{id}}" as TypedDocument<
  { me: { id: string } | null },
  { [key: string]: never }
>;
const LeaveDocument = "mutation Leave{leave}" as TypedDocument<
  { leave: boolean },
  { [key: string]: never }
>;
const DOCUMENTS = [
  ["a read", MeDocument],
  ["a mutation", LeaveDocument],
] as const;

const SECOND = 1000;
const UNAVAILABLE = "GraphQL request Me failed: unavailable";

const realFetch = globalThis.fetch;

let keycloak: KeycloakStub;
let authModule: AuthModule;
let tokens: typeof import("@/lib/graphql/access-token");
let requests: typeof import("@/lib/graphql/request");
let answerBackend: () => Response | Promise<Response>;
let received: (string | null)[];

const canStoreCookies = () => tokens.canStoreCookies();
const send = () => requests.authRequest(MeDocument);

function signedIn() {
  return createSignedInJar(authModule.auth);
}

async function signedInWithExpiredToken() {
  const jar = await signedIn();
  travel(5 * MINUTE);
  return jar;
}

async function storedToken(jar: CookieJar) {
  return (await authModule.readStoredSession(jar.headers()))?.accessToken;
}

async function sessionOf(jar: CookieJar) {
  return (await authModule.readStoredSession(jar.headers()))?.session;
}

async function viewerOf(jar: CookieJar): Promise<Viewer> {
  const stored = await authModule.readStoredSession(jar.headers());
  if (!stored?.subject) throw new Error("There is no person");
  return { subject: stored.subject, session: stored.session, name: stored.user.name };
}

async function isUnavailableFor(result: unknown, jar: CookieJar) {
  return isDeepStrictEqual(result, { kind: "unavailable", viewer: await viewerOf(jar) });
}

async function isRefusal(result: TokenResult, jar: CookieJar) {
  return (
    result.kind === "refused" &&
    Object.keys(result).length === 2 &&
    result.session === (await sessionOf(jar))
  );
}

function newestToken() {
  return `stub-access-${keycloak.issued}`;
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
  tokens = await import("@/lib/graphql/access-token");
  requests = await import("@/lib/graphql/request");
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    if (!request.url.startsWith("http://backend.test/")) return realFetch(input, init);
    received.push(request.headers.get("authorization"));
    return answerBackend();
  });
  keycloak.singleUseRefresh = true;
  answerBackend = () => Response.json({ data: {} });
  received = [];
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetKeycloak(keycloak);
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await keycloak.close();
});

function jarWithCookie() {
  const jar = createCookieJar();
  jar.absorb(new Headers({ "set-cookie": "kept=1" }));
  return jar;
}

describe("SignedOutError", () => {
  it("gives the session to who asks for it and never prints it", () => {
    const error = new tokens.SignedOutError("secret-session");

    expect(error.session).toBe("secret-session");
    expect(inspect(error, { showHidden: true })).not.toContain("secret-session");
    expect(String(error)).not.toContain("secret-session");
    expect(JSON.stringify(error)).not.toContain("secret-session");
  });
});

describe("canStoreCookies", () => {
  it("tells where cookies can be stored", async () => {
    const jar = jarWithCookie();
    const generateMetadata = async () => ({ title: String(await canStoreCookies()) });

    const action = await runServerAction(jar, canStoreCookies, canStoreCookies);
    const route = await runRouteHandler(jar, async () => Response.json(await canStoreCookies()));
    const page = await runPageRender(jar.headers(), canStoreCookies);
    const metadata = await runPageRender(jar.headers(), generateMetadata);

    expect(action).toMatchObject({ result: true, rendered: false });
    expect(await route.json()).toBe(true);
    expect(page.result).toBe(false);
    expect(metadata.result.title).toBe("false");
    expect(await runAfterAction(jar, canStoreCookies)).toBe(false);
  });

  it("marks no cookie as changed and does not bring back a render", async () => {
    const jar = jarWithCookie();

    const action = await runServerAction(jar, canStoreCookies);
    const route = await runRouteHandler(jar, async () => Response.json(await canStoreCookies()));

    expect(action.rendersPage).toBe(false);
    expect(action.responseHeaders.getSetCookie()).toEqual([]);
    expect(route.headers.getSetCookie()).toEqual([]);
    expect(jar.names()).toEqual(["kept"]);
  });

  it("is judged by a helper that notices a written cookie", async () => {
    const action = await runServerAction(jarWithCookie(), async () => {
      (await cookies()).set("written", "1");
    });

    expect(action.rendersPage).toBe(true);
    expect(action.responseHeaders.getSetCookie()).toEqual(["written=1; Path=/"]);
  });
});

describe("currentCookieHeaders", () => {
  it("keeps every value as it came and leaves deleted cookies out", async () => {
    const jar = createCookieJar();
    jar.absorb(new Headers({ "set-cookie": "signed=a%2Bb%3D%3B" }));
    jar.absorb(new Headers({ "set-cookie": "gone=1" }));
    const { result, rendered } = await runServerAction(
      jar,
      async () => {
        (await cookies()).delete("gone");
        (await cookies()).set("added", "x y", { path: "/", httpOnly: true, maxAge: 60 });
        return (await tokens.currentCookieHeaders()).get("cookie");
      },
      async () => (await tokens.currentCookieHeaders()).get("cookie"),
    );
    expect(result).toBe("signed=a%2Bb%3D%3B; added=x%20y");
    expect(rendered).toBe(result);
  });
});

describe("readToken", () => {
  it("finds no session for a visitor and after an idle hour", async () => {
    const idle = await signedIn();
    travel(61 * MINUTE);
    for (const jar of [createCookieJar(), idle]) {
      const { result } = await runServerAction(jar, tokens.readToken);
      expect(result).toEqual({ kind: "noSession" });
    }
  });

  it("is unavailable when the session cannot be read", async () => {
    vi.spyOn(authModule.auth.api, "readStored").mockRejectedValueOnce(new Error("broken"));
    const { result } = await runServerAction(await signedIn(), tokens.readToken);
    expect(isDeepStrictEqual(result, { kind: "unavailable", viewer: null })).toBe(true);
  });

  it("is refused when the session has no access token", async () => {
    const jar = await signedIn();
    dropAccountCookie(jar);
    const { result } = await runServerAction(jar, tokens.readToken);
    expect(await isRefusal(result, jar)).toBe(true);
  });

  it("gives a stored token that is valid for more than 5 seconds", async () => {
    const jar = await signedIn();
    travel(5 * MINUTE - 10 * SECOND);
    const before = keycloak.refreshes;
    const { result } = await runServerAction(jar, tokens.readToken);
    expect(result).toMatchObject({ kind: "token", token: newestToken() });
    expect(result.kind === "token" && result.expiresAt).toBeGreaterThan(Date.now());
    expect(keycloak.refreshes).toBe(before);
  });

  it("gives a stored token without a known end", async () => {
    const jar = await signedIn();
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    await runServerAction(jar, () =>
      authModule.storeSession(jar.headers(), { ...renewed, accessTokenExpiresAt: null }),
    );
    travel(30 * MINUTE);
    const { result } = await runServerAction(jar, tokens.readToken);
    expect(result).toMatchObject({ kind: "token", token: renewed.accessToken, expiresAt: null });
  });

  it.each([
    ["an action", 5 * MINUTE],
    ["an action, in the last 5 seconds", 5 * MINUTE - 3 * SECOND],
  ])("renews an expiring token in %s", async (_where, age) => {
    const jar = await signedIn();
    travel(age);
    const before = keycloak.refreshes;
    const { result, responseHeaders } = await runServerAction(jar, tokens.readToken);
    expect(result).toMatchObject({ kind: "token", token: newestToken() });
    expect(keycloak.refreshes).toBe(before + 1);
    expect(responseHeaders.getSetCookie()).toEqual([]);
  });

  it("an ordinary renewal is not started by a page render, by generateMetadata or by the render behind an action", async () => {
    const jar = await signedIn();
    const old = newestToken();
    const before = keycloak.refreshes;
    const generateMetadata = async () => ({ token: await tokens.readToken() });
    const readEverywhere = async () => [
      (await runPageRender(jar.headers(), tokens.readToken)).result,
      (await runPageRender(jar.headers(), generateMetadata)).result.token,
      (await runServerAction(jar, async () => {}, tokens.readToken)).rendered,
    ];

    travel(5 * MINUTE - 3 * SECOND);
    expect(await readEverywhere()).toMatchObject(Array(3).fill({ kind: "token", token: old }));
    travel(3 * SECOND);
    for (const result of await readEverywhere()) {
      expect(await isUnavailableFor(result, jar)).toBe(true);
    }
    expect(keycloak.refreshes).toBe(before);
  });

  it("is refused when Keycloak refuses the renewal", async () => {
    const jar = await signedInWithExpiredToken();
    keycloak.refuseRefresh = true;
    const { result } = await runServerAction(jar, tokens.readToken);
    expect(await isRefusal(result, jar)).toBe(true);
  });

  it.each(REFRESH_OUTAGES)("is unavailable when the renewal ends in %s", async (_why, fail) => {
    const jar = await signedInWithExpiredToken();
    keycloak.failRefresh = fail;
    const { result } = await runServerAction(jar, tokens.readToken);
    expect(await isUnavailableFor(result, jar)).toBe(true);

    keycloak.failRefresh = null;
    expect((await runServerAction(jar, tokens.readToken)).result.kind).toBe("token");
  });

  it("is unavailable when Keycloak does not answer", async () => {
    const jar = await signedIn();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    keycloak.tokenDelay = MINUTE;
    travel(5 * MINUTE);
    const { result } = await runPastKeycloakTimeout(
      keycloak,
      runServerAction(jar, tokens.readToken),
    );
    expect(await isUnavailableFor(result, jar)).toBe(true);
  });

  it.each([
    ["no token", { accessToken: "" }],
    ["a token that has expired", { accessTokenExpiresAt: new Date(0) }],
  ])("is unavailable when the renewal gives %s", async (_what, change) => {
    const jar = await signedInWithExpiredToken();
    const renewed = await authModule.renewKeycloakTokens(jar.headers());
    vi.spyOn(authModule.auth.api, "refreshToken").mockResolvedValueOnce({
      ...renewed,
      idToken: undefined,
      accessTokenExpiresAt: undefined,
      refreshTokenExpiresAt: undefined,
      scope: undefined,
      providerId: "keycloak",
      accountId: "account",
      ...change,
    });
    const { result } = await runServerAction(jar, tokens.readToken);
    expect(await isUnavailableFor(result, jar)).toBe(true);
  });
});

describe("one answer for one render", () => {
  const settle = (work: Promise<unknown>) => work.catch((error: unknown) => error);
  const leave = () => requests.authRequest(LeaveDocument);
  const countSessionReads = () => vi.spyOn(authModule.auth.api, "readStored");
  const tokenIn = (result: TokenResult | undefined) =>
    result?.kind === "token" ? result.token : null;

  const PEOPLE_WITHOUT_ACCOUNT: [string, () => Promise<CookieJar>][] = [
    [
      "without its account cookie",
      async () => {
        const jar = await signedIn();
        dropAccountCookie(jar);
        return jar;
      },
    ],
    ["with another person's account cookie", () => mixTwoPeople(authModule, keycloak)],
  ];

  it("one render asks once", async () => {
    const jar = await signedIn();
    const reads = countSessionReads();

    await runPageRender(jar.headers(), () =>
      Promise.all([
        tokens.currentSession(),
        tokens.readToken(),
        tokens.readToken(),
        tokens.readToken(),
        send(),
      ]),
    );

    expect(reads).toHaveBeenCalledOnce();
    expect(received).toEqual([`Bearer ${newestToken()}`]);
  });

  it("the first answer stands when the token runs out between two reads of a render", async () => {
    const jar = await signedIn();

    const { result } = await runPageRender(jar.headers(), async () => {
      const first = await tokens.readToken();
      travel(5 * MINUTE);
      return [first, await tokens.readToken()].map(tokenIn);
    });

    expect(result).toEqual([newestToken(), newestToken()]);
  });

  describe.each(PEOPLE_WITHOUT_ACCOUNT)("a session %s", (_what, open) => {
    const RENDERS: [string, <T>(jar: CookieJar, render: () => Promise<T>) => Promise<T>][] = [
      ["a page render", async (jar, render) => (await runPageRender(jar.headers(), render)).result],
      [
        "the render behind an action",
        async (jar, render) => {
          const { rendered } = await runServerAction(jar, async () => {}, render);
          return rendered!;
        },
      ],
    ];

    it.each(RENDERS)("is nobody in %s", async (_where, renderIn) => {
      const jar = await open();

      const { token, session, left } = await renderIn(jar, async () => ({
        token: await tokens.readToken(),
        session: await tokens.currentSession(),
        read: await send(),
        left: await settle(leave()),
      }));

      expect(isDeepStrictEqual(token, { kind: "noSession" })).toBe(true);
      expect(session === null).toBe(true);
      expect(left).toBeInstanceOf(tokens.SignedOutError);
      expect((left as InstanceType<typeof tokens.SignedOutError>).session === null).toBe(true);
      expect(received).toEqual([null]);
    });

    it("sends no read that needs a person, and names no session", async () => {
      const { exchange } = await import("@/lib/graphql/exchange");
      const jar = await open();

      const { result } = await runPageRender(jar.headers(), () =>
        exchange({ query: MeDocument }, { auth: "required" }),
      );

      expect(isDeepStrictEqual(result, { kind: "signedOut", session: null })).toBe(true);
      expect(received).toEqual([]);
    });
  });

  it("a token that cannot be fetched keeps its person", async () => {
    const jar = await signedInWithExpiredToken();
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];

    const { result: rendered } = await runPageRender(jar.headers(), async () => ({
      token: await tokens.readToken(),
      name: (await tokens.currentSession())?.user.name,
      failures: [await settle(send()), await settle(leave())],
    }));
    const { result: acted } = await runServerAction(jar, tokens.readToken);

    expect(await isUnavailableFor(rendered.token, jar)).toBe(true);
    expect(await isUnavailableFor(acted, jar)).toBe(true);
    expect(rendered.name).toBe("Test User");
    expect(rendered.failures).toEqual([
      new Error(UNAVAILABLE),
      new Error("GraphQL request Leave failed: unavailable"),
    ]);
    expect(received).toEqual([]);
  });

  it("a session that cannot be read names nobody", async () => {
    const jar = await signedIn();
    countSessionReads().mockRejectedValue(new Error("broken"));

    const { result: rendered } = await runPageRender(jar.headers(), async () => ({
      token: await tokens.readToken(),
      session: await settle(tokens.currentSession().then(() => "read")),
      read: await settle(send()),
    }));
    const { result: acted } = await runServerAction(jar, tokens.readToken);

    const { token, session, read } = rendered;
    for (const result of [token, acted]) {
      expect(isDeepStrictEqual(result, { kind: "unavailable", viewer: null })).toBe(true);
    }
    expect(session).toEqual(new Error("The session could not be read"));
    expect(read).toEqual(new Error(UNAVAILABLE));
    expect(received).toEqual([]);
  });

  it("in an action the second read sees what keep() stored", async () => {
    const readTwice = async () => {
      const first = await tokens.readToken();
      if (first.kind === "token") await first.keep();
      return [first, await tokens.readToken()].map(tokenIn);
    };
    const inAction = await signedInWithExpiredToken();
    let before = keycloak.refreshes;
    const { result } = await runServerAction(inAction, readTwice);
    expect(result).toEqual([newestToken(), newestToken()]);
    expect(await storedToken(inAction)).toBe(newestToken());
    expect(keycloak.refreshes).toBe(before + 1);

    const inRoute = await signedInWithExpiredToken();
    before = keycloak.refreshes;
    const response = await runRouteHandler(inRoute, async () => Response.json(await readTwice()));
    expect(await response.json()).toEqual([newestToken(), newestToken()]);
    expect(keycloak.refreshes).toBe(before + 1);
  });

  it("the next request asks again", async () => {
    const jar = await signedIn();
    const first = await runPageRender(jar.headers(), tokens.readToken);
    expect(first.result.kind).toBe("token");
    await signOut(authModule.auth, jar);

    const second = await runPageRender(jar.headers(), tokens.readToken);

    expect(second.result.kind).toBe("noSession");
  });

  it("the render behind an action asks again", async () => {
    const jar = await signedInWithExpiredToken();
    const old = newestToken();

    const { result, rendered } = await runServerAction(
      jar,
      async () => {
        const renewed = await tokens.readToken();
        if (renewed.kind === "token") await renewed.keep();
        return tokenIn(renewed);
      },
      tokens.readToken,
    );

    expect(result).toBe(newestToken());
    expect(tokenIn(rendered)).toBe(newestToken());
    expect(newestToken()).not.toBe(old);
  });

  it("two people rendered at the same moment each get their own answer", async () => {
    const first = await signedIn();
    const second = createCookieJar();
    await signInAsSecondPerson(authModule.auth, keycloak, second);
    const who = async () => {
      const result = await tokens.readToken();
      return [result.kind === "token" && result.name, (await tokens.currentSession())?.user.name];
    };

    const answers = await Promise.all(
      [first, second].map((jar) => runPageRender(jar.headers(), who)),
    );

    expect(answers.map(({ result }) => result)).toEqual([
      ["Test User", "Test User"],
      ["Second Person", "Second Person"],
    ]);
  });

  it("static generation is stopped, not answered", async () => {
    for (const ask of [tokens.readToken, tokens.currentSession]) {
      const error = await settle(runStaticGeneration<unknown>(ask));
      expect(isDynamicServerError(error)).toBe(true);
    }
  });
});

describe("whose token it is", () => {
  const SECOND_PERSON = "second-person";

  it.each([
    ["stored", 0],
    ["renewed", 5 * MINUTE],
  ])("is read together with a token that is %s", async (_how, age) => {
    const jar = await signedIn();
    travel(age);
    const { result } = await runServerAction(jar, tokens.readToken);
    if (result.kind !== "token") throw new Error("There is no token");
    expect(result.subject).toBe(KEYCLOAK_STUB_PROFILE.sub);
    expect(result.session === (await sessionOf(jar))).toBe(true);
  });

  it("a session is named by the key of its token", async () => {
    const jar = await signedIn();
    const stored = await authModule.readStoredSession(jar.headers());
    const { result } = await runServerAction(jar, tokens.readToken);
    const session = result.kind === "token" ? result.session : null;

    expect(stored?.session === sessionKeyOf(jar)).toBe(true);
    expect(session === sessionKeyOf(jar)).toBe(true);
    expect(session === stored?.user.id).toBe(false);
  });

  it("the session is another one after every sign-in, the subject stays", async () => {
    const jar = await signedIn();
    const { result: before } = await runServerAction(jar, tokens.readToken);
    await signIn(authModule.auth, jar);
    const { result: after } = await runServerAction(jar, tokens.readToken);
    if (before.kind !== "token" || after.kind !== "token") throw new Error("There is no token");
    expect(after.subject).toBe(before.subject);
    expect(after.session === before.session).toBe(false);
  });

  it("a save for A with B's cookies is not sent", async () => {
    const { exchange } = await import("@/lib/graphql/exchange");
    const jar = await signedIn();
    await signInAsSecondPerson(authModule.auth, keycloak, jar);
    const saveFor = async (owner: string) =>
      (await runServerAction(jar, () => exchange({ query: LeaveDocument }, { auth: { owner } })))
        .result.kind;

    expect(await saveFor(KEYCLOAK_STUB_PROFILE.sub)).toBe("someoneElse");
    expect(received).toEqual([]);
    expect(await saveFor(SECOND_PERSON)).toBe("answer");
    expect(received).toEqual([`Bearer ${newestToken()}`]);
  });
});

describe("renewToken", () => {
  it("gives the stored token without a renewal when it is not the refused one", async () => {
    const jar = await signedIn();
    const before = keycloak.refreshes;
    const { result } = await runServerAction(jar, () => tokens.renewToken("stub-access-old"));
    expect(result).toMatchObject({ kind: "token", token: newestToken() });
    expect(keycloak.refreshes).toBe(before);
  });

  it("renews when the stored token differs but has expired", async () => {
    const jar = await signedInWithExpiredToken();
    const before = keycloak.refreshes;
    const { result } = await runServerAction(jar, () => tokens.renewToken("stub-access-old"));
    expect(result).toMatchObject({ kind: "token", token: newestToken() });
    expect(keycloak.refreshes).toBe(before + 1);
  });

  it("renews the refused token although it has not expired", async () => {
    const jar = await signedIn();
    const refused = newestToken();
    const { result } = await runServerAction(jar, () => tokens.renewToken(refused));
    expect(result).toMatchObject({ kind: "token", token: newestToken() });
    expect(newestToken()).not.toBe(refused);
  });

  it("a page render notices that it cannot store cookies and leaves the refresh token alone", async () => {
    const jar = await signedIn();
    const before = keycloak.refreshes;
    const { result, responseHeaders } = await runPageRender(jar.headers(), () =>
      tokens.renewToken(newestToken()),
    );
    expect(result).toEqual({ kind: "cannotStore" });
    expect(keycloak.refreshes).toBe(before);
    expect(responseHeaders.getSetCookie()).toEqual([]);
  });

  it("tells a missing session, a refusal and an outage apart", async () => {
    const jar = await signedIn();
    const renew = async (person: CookieJar) =>
      (await runServerAction(person, () => tokens.renewToken(newestToken()))).result.kind;
    expect(await renew(createCookieJar())).toBe("noSession");
    keycloak.refuseRefresh = true;
    expect(await renew(jar)).toBe("refused");
    keycloak.refuseRefresh = false;
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];
    expect(await renew(jar)).toBe("unavailable");
  });
});

describe("where the new tokens go", () => {
  it("a server action stores them and the next request uses them", async () => {
    const jar = await signedInWithExpiredToken();
    const { responseHeaders } = await runServerAction(jar, send);
    const fresh = newestToken();
    expect(responseHeaders.getSetCookie().join()).toContain("better-auth.account_data=");
    expect(await storedToken(jar)).toBe(fresh);
    await runServerAction(jar, send);
    expect(received).toEqual([`Bearer ${fresh}`, `Bearer ${fresh}`]);
  });

  it("a route handler stores them and the next request uses them", async () => {
    const jar = await signedInWithExpiredToken();
    const response = await runRouteHandler(jar, async () => Response.json(await send()));
    const fresh = newestToken();
    expect(response.headers.getSetCookie().join()).toContain("better-auth.account_data=");
    expect(await storedToken(jar)).toBe(fresh);
    await runServerAction(jar, send);
    expect(received).toEqual([`Bearer ${fresh}`, `Bearer ${fresh}`]);
  });

  it("headers() keeps the old cookies for the rest of the action and its render, cookies() has the new ones", async () => {
    const jar = await signedIn();
    const old = newestToken();
    const tokenIn = async (source: Headers) =>
      (await authModule.readStoredSession(source))?.accessToken;
    const read = async () => ({
      viaHeaders: await tokenIn(await headers()),
      viaCookies: await tokenIn(await tokens.currentCookieHeaders()),
    });
    const { result, rendered } = await runServerAction(
      jar,
      async () => {
        const renewed = await tokens.renewToken(old);
        if (renewed.kind === "token") await renewed.keep();
        return read();
      },
      read,
    );
    const fresh = newestToken();
    expect(fresh).not.toBe(old);
    expect(result).toEqual({ viaHeaders: old, viaCookies: fresh });
    expect(rendered).toEqual({ viaHeaders: old, viaCookies: fresh });
  });

  it("a later request of the same action does not meet the 401 again", async () => {
    const jar = await signedIn();
    const refused = newestToken();
    const before = keycloak.refreshes;
    await runServerAction(
      jar,
      async () => {
        const renewed = await tokens.renewToken(refused);
        if (renewed.kind === "token") await renewed.keep();
        await send();
        await send();
      },
      send,
    );
    expect(keycloak.refreshes).toBe(before + 1);
    expect(received).toEqual(Array(3).fill(`Bearer ${newestToken()}`));
  });
});

describe("authRequest", () => {
  const settle = (work: Promise<unknown>) => work.catch((error: unknown) => error);

  it("a refused session reads as nobody at /get-session afterwards, and no cookie is written", async () => {
    const jar = await signedInWithExpiredToken();
    keycloak.refuseRefresh = true;
    const whoIsHere = async () =>
      (await readSessionOverHttp(authModule.auth, jar.headers())).json();
    expect((await whoIsHere())?.subject === KEYCLOAK_STUB_PROFILE.sub).toBe(true);

    const { responseHeaders } = await runServerAction(jar, () => send().catch(() => null));

    expect(responseHeaders.has("set-cookie")).toBe(false);
    expect((await whoIsHere()) === null).toBe(true);
  });

  it("sends a visitor's request without a token", async () => {
    await runServerAction(createCookieJar(), send);
    expect(received).toEqual([null]);
  });

  it("sends nothing when the session is refused or the token cannot be fetched", async () => {
    keycloak.refuseRefresh = true;
    const refusedJar = await signedInWithExpiredToken();
    const { result: refused } = await runServerAction(refusedJar, () => settle(send()));
    expect(refused).toBeInstanceOf(tokens.SignedOutError);

    keycloak.refuseRefresh = false;
    keycloak.failRefresh = REFRESH_OUTAGES[0][1];
    const jar = await signedInWithExpiredToken();
    const { result: unavailable } = await runServerAction(jar, () => settle(send()));
    expect(unavailable).toEqual(new Error(UNAVAILABLE));
    expect(received).toEqual([]);
  });

  it.each([
    ["checking the session", "importKey", 1],
    ["extending the session", "encrypt", 10],
  ] as const)("never sends a signed-in person's request without a token when %s fails", async (_what, operation, minutes) => {
    const jar = await signedIn();
    travel(minutes * MINUTE);
    breakCrypto(operation);
    const { result, responseHeaders } = await runServerAction(jar, () => settle(send()));
    expect(result).toBeInstanceOf(Error);
    expect(received).not.toContain(null);
    expect(responseHeaders.getSetCookie()).toEqual([]);
  });

  it("sends nothing with the tokens of the person who was signed in before", async () => {
    const jar = await mixTwoPeople(authModule, keycloak);
    const { result } = await runServerAction(jar, () => settle(send()));
    expect(result).toBeInstanceOf(tokens.SignedOutError);
    expect(received).toEqual([]);
  });

  describe.each(DOCUMENTS)("with %s", (_what, document) => {
    const act = () => settle(requests.authRequest<unknown, { [key: string]: never }>(document));

    async function expectNoCookie(jar: CookieJar) {
      const { responseHeaders, rendersPage } = await runServerAction(jar, act);
      expect(responseHeaders.getSetCookie()).toEqual([]);
      expect(rendersPage).toBe(false);
    }

    it("an action of a signed-out person writes no cookie after an idle hour", async () => {
      const jar = await signedIn();
      travel(61 * MINUTE);
      await expectNoCookie(jar);
    });

    it("an action of a signed-out person writes no cookie when refused, with a session of 1 minute", async () => {
      const jar = await signedInWithExpiredToken();
      travel(MINUTE);
      await runServerAction(jar, () => authModule.storeSession(jar.headers(), null));
      travel(MINUTE);
      keycloak.refuseRefresh = true;
      await expectNoCookie(jar);
      expect(received).toEqual([]);
    });

    it("an action of a signed-out person writes no cookie when refused, with a session of 10 minutes", async () => {
      const jar = await signedIn();
      travel(10 * MINUTE);
      keycloak.refuseRefresh = true;
      await expectNoCookie(jar);
      expect(received).toEqual([]);
    });
  });

  it.each([
    ["HTTP 401", () => new Response(null, { status: 401 })],
    [
      "UNAUTHORIZED",
      () =>
        Response.json({
          data: null,
          errors: [{ message: "Refused", extensions: { classification: "UNAUTHORIZED" } }],
        }),
    ],
    ["no answer", () => Promise.reject(new TypeError("fetch failed"))],
  ])("a request that fails with %s writes no cookie", async (_why, answer) => {
    const jar = await signedInWithExpiredToken();
    travel(5 * MINUTE);
    answerBackend = answer;
    const { responseHeaders, rendersPage } = await runServerAction(jar, () => settle(send()));
    expect(received).toEqual([`Bearer ${newestToken()}`]);
    expect(responseHeaders.getSetCookie()).toEqual([]);
    expect(rendersPage).toBe(false);
  });

  it.each([
    ["HTTP 500", () => new Response(null, { status: 500 })],
    ["an answer that is not JSON", () => new Response("<html>")],
    [
      "another error",
      () =>
        Response.json({
          data: null,
          errors: [{ message: "No", extensions: { classification: "FORBIDDEN" } }],
        }),
    ],
  ])("%s stores the renewed token, since the server accepted it", async (_why, answer) => {
    const jar = await signedInWithExpiredToken();
    answerBackend = answer;
    await runServerAction(jar, () => settle(send()));
    expect(await storedToken(jar)).toBe(newestToken());
  });

  it("a timeout stores the renewed token", async () => {
    const jar = await signedInWithExpiredToken();
    const limit = new AbortController();
    answerBackend = () => {
      limit.abort(new DOMException("The time limit has passed", "TimeoutError"));
      return Promise.reject(limit.signal.reason);
    };
    const { result } = await runServerAction(jar, () =>
      settle(requests.authRequest(MeDocument, {}, { signal: limit.signal })),
    );
    expect(result).toMatchObject({ name: "TimeoutError" });
    expect(await storedToken(jar)).toBe(newestToken());
  });

  describe("that outlasts its token", () => {
    const answerAfter = (seconds: number) => {
      answerBackend = () => {
        travel(seconds * SECOND);
        return Response.json({ data: {} });
      };
    };

    async function signedInWithSecondsLeft(seconds: number) {
      const jar = await signedIn();
      travel(5 * MINUTE - seconds * SECOND);
      return jar;
    }

    it.each([
      ["has run out", 9],
      ["is about to run out", 4],
    ])("leaves the render behind the action a fresh token when the old one %s", async (_state, seconds) => {
      const jar = await signedInWithSecondsLeft(8);
      const old = newestToken();
      const before = keycloak.refreshes;
      answerAfter(seconds);

      const { rendered } = await runServerAction(jar, send, tokens.readToken);

      expect(received).toEqual([`Bearer ${old}`]);
      expect(keycloak.refreshes).toBe(before + 1);
      expect(rendered).toMatchObject({ kind: "token", token: newestToken() });
      expect(newestToken()).not.toBe(old);
      expect(await storedToken(jar)).toBe(newestToken());
    });

    it("also when that token was itself renewed for the action", async () => {
      const jar = await signedInWithExpiredToken();
      const before = keycloak.refreshes;
      answerAfter(5 * 60);
      const { rendered } = await runServerAction(jar, send, tokens.readToken);
      expect(keycloak.refreshes).toBe(before + 2);
      expect(rendered).toMatchObject({ kind: "token", token: newestToken() });
    });

    it("renews once for several requests of the action", async () => {
      const jar = await signedInWithSecondsLeft(8);
      const before = keycloak.refreshes;
      answerAfter(5);
      await runServerAction(jar, () => Promise.all([send(), send()]));
      expect(received).toHaveLength(2);
      expect(keycloak.refreshes).toBe(before + 1);
      expect(await storedToken(jar)).toBe(newestToken());
    });

    it.each([
      ["a refusal", () => (keycloak.refuseRefresh = true)],
      ["an outage", () => (keycloak.failRefresh = REFRESH_OUTAGES[0][1])],
    ])("writes nothing after %s, and the answer still counts", async (_what, fail) => {
      const jar = await signedInWithSecondsLeft(8);
      answerAfter(9);
      fail();
      const { result, responseHeaders, rendersPage } = await runServerAction(jar, send);
      expect(result).toEqual({ data: {} });
      expect(responseHeaders.getSetCookie()).toEqual([]);
      expect(rendersPage).toBe(false);
    });

    it("renews nothing when the server refused the token", async () => {
      const jar = await signedInWithSecondsLeft(8);
      const before = keycloak.refreshes;
      answerBackend = () => {
        travel(9 * SECOND);
        return new Response(null, { status: 401 });
      };
      const { responseHeaders } = await runServerAction(jar, () => settle(send()));
      expect(keycloak.refreshes).toBe(before);
      expect(responseHeaders.getSetCookie()).toEqual([]);
    });

    it("renews nothing in a page render", async () => {
      const jar = await signedInWithSecondsLeft(8);
      const before = keycloak.refreshes;
      answerAfter(9);
      const { result, responseHeaders } = await runPageRender(jar.headers(), send);
      expect(result).toEqual({ data: {} });
      expect(keycloak.refreshes).toBe(before);
      expect(responseHeaders.getSetCookie()).toEqual([]);
    });
  });

  it("a keep() that fails does not throw, and the saved change stays a success", async () => {
    const jar = await signedInWithExpiredToken();
    answerBackend = () => Response.json({ data: { leave: true } });
    vi.spyOn(authModule.auth.api, "store").mockRejectedValueOnce(new Error("broken"));
    const { result } = await runServerAction(jar, () => requests.authRequest(LeaveDocument));
    expect(result).toEqual({ data: { leave: true } });
    expect(console.error).toHaveBeenCalledOnce();
  });
});

describe("signing out while an action is still running", () => {
  const ENDED_SESSIONS = "better-auth.ended_sessions";
  const isAuthCookie = (name: string) => name.startsWith("better-auth.");

  async function openPage(
    jar: CookieJar,
    dest: "document" | "empty" = "document",
    requestHeaders = jar.headers(),
  ) {
    const { default: proxy } = await import("@/proxy");
    requestHeaders.set("sec-fetch-dest", dest);
    const response = await proxy(
      new NextRequest(`${APP_URL}/en/games`, { headers: requestHeaders }),
    );
    jar.absorb(response.headers);
    return new Headers({ cookie: response.headers.get("x-middleware-request-cookie") ?? "" });
  }

  async function signOutThroughRoute(jar: CookieJar) {
    const { POST } = await import("@/app/api/auth/[...all]/route");
    const response = await POST(
      new Request(`${APP_URL}/api/auth/sign-out`, {
        method: "POST",
        headers: jar.headers({ "content-type": "application/json", origin: APP_URL }),
        body: "{}",
      }),
    );
    jar.absorb(response.headers);
  }

  async function loseSessionInProxy(jar: CookieJar) {
    dropAccountCookie(jar);
    await openPage(jar);
  }

  const SESSION_LEFT_BY_PROXY = ["better-auth.session_data", "better-auth.session_token"];
  const WAYS: [string, (jar: CookieJar) => Promise<unknown>, string[]][] = [
    ["the browser's own call", (jar) => signOut(authModule.auth, jar), [ENDED_SESSIONS]],
    ["the auth route", signOutThroughRoute, [ENDED_SESSIONS]],
    ["the proxy, which ends a refused session", loseSessionInProxy, SESSION_LEFT_BY_PROXY],
  ];
  const AGES: [string, number][] = [
    ["not due to be extended", 5 * MINUTE - 3 * SECOND],
    ["due to be extended", 10 * MINUTE],
  ];

  describe.each(AGES)("with a session %s", (_age, age) => {
    async function slowAction(meanwhile: (jar: CookieJar) => Promise<unknown>) {
      const jar = await signedIn();
      travel(age);
      let oldToken = "";
      answerBackend = async () => {
        oldToken = newestToken();
        await meanwhile(jar);
        return Response.json({ data: {} });
      };
      const { responseHeaders } = await runServerAction(jar, send);
      expect(received).toEqual([`Bearer ${oldToken}`]);
      answerBackend = () => Response.json({ data: {} });
      received = [];
      return { jar, responseHeaders };
    }

    it.each(WAYS)("through %s stays signed out", async (_way, end, left) => {
      const { jar, responseHeaders } = await slowAction(async (browser) => {
        await end(browser);
        expect(browser.names().filter(isAuthCookie)).toEqual(left);
      });
      expect(responseHeaders.getSetCookie()).toEqual([]);
      expect(jar.names().filter(isAuthCookie)).toEqual(left);
      await runServerAction(jar, send);
      expect(received).toEqual([null]);
    });

    it.each<(typeof WAYS)[number]>([
      ...WAYS,
      ["a sign-in over the open session", async () => {}, []],
    ])("through %s leaves the next person with their own tokens", async (_way, end) => {
      let secondToken = "";
      let secondCookies: string | null = null;
      const { jar } = await slowAction(async (browser) => {
        await end(browser);
        await signInAsSecondPerson(authModule.auth, keycloak, browser);
        secondToken = newestToken();
        secondCookies = browser.headers().get("cookie");
      });
      expect(jar.headers().get("cookie") === secondCookies).toBe(true);

      const { fetchCurrentUser, getAccessToken } = await import("@/components/auth/actions");
      await runServerAction(jar, send);
      await runServerAction(jar, fetchCurrentUser);
      await runPageRender(await openPage(jar), send);
      expect(received).toEqual(Array(3).fill(`Bearer ${secondToken}`));
      const { result } = await runServerAction(jar, getAccessToken);
      expect(result?.token).toBe(secondToken);
      expect((await authModule.readStoredSession(jar.headers()))?.user.name).toBe("Second Person");
    });
  });

  it("does not bring the session back when its cookies arrive after the sign-out", async () => {
    const jar = await signedIn();
    travel(10 * MINUTE);
    const late = createCookieJar();
    for (const pair of (jar.headers().get("cookie") ?? "").split("; ")) {
      late.absorb(new Headers({ "set-cookie": pair }));
    }
    await runServerAction(late, send);
    received = [];
    const names = late.names();
    await signOut(authModule.auth, jar);

    await runServerAction(late, send);
    const rendered = await openPage(late);
    expect(rendered.get("cookie")?.includes("better-auth.")).toBe(false);
    await runPageRender(rendered, send);

    expect(received).toEqual([null, null]);
    expect(names).toContain("better-auth.session_token");
    expect(late.names().filter(isAuthCookie)).toEqual(names);
  });

  it("the same person who signs in again meanwhile keeps the new session", async () => {
    const jar = await signedIn();
    travel(10 * MINUTE);
    let newCookies: string | null = null;
    answerBackend = async () => {
      await signOut(authModule.auth, jar);
      await signIn(authModule.auth, jar);
      newCookies = jar.headers().get("cookie");
      return Response.json({ data: {} });
    };
    await runServerAction(jar, send);
    expect(jar.headers().get("cookie") === newCookies).toBe(true);
    expect(await storedToken(jar)).toBe(newestToken());
  });

  it("a late link of the person before leaves the next person's cookies alone", async () => {
    const jar = await signedIn();
    travel(10 * MINUTE);
    const late = jar.headers();
    await signInAsSecondPerson(authModule.auth, keycloak, jar);
    const secondToken = newestToken();
    const secondCookies = jar.headers().get("cookie");

    const rendered = await openPage(jar, "empty", late);

    expect(rendered.get("cookie")?.includes("better-auth.")).toBe(false);
    expect(jar.headers().get("cookie") === secondCookies).toBe(true);
    await runServerAction(jar, send);
    expect(received).toEqual([`Bearer ${secondToken}`]);
  });

  it("the same person who signs in over their own session keeps the new one", async () => {
    const jar = await signedIn();
    travel(10 * MINUTE);
    let newCookies: string | null = null;
    answerBackend = async () => {
      await signIn(authModule.auth, jar);
      newCookies = jar.headers().get("cookie");
      return Response.json({ data: {} });
    };
    await runServerAction(jar, send);
    expect(jar.headers().get("cookie") === newCookies).toBe(true);

    answerBackend = () => Response.json({ data: {} });
    received = [];
    travel(6 * MINUTE);
    await runServerAction(jar, send);
    expect(received).toEqual([`Bearer ${newestToken()}`]);
    expect(await storedToken(jar)).toBe(newestToken());
  });

  const overwrite = (jar: CookieJar, cookie: string) =>
    jar.absorb(new Headers({ "set-cookie": cookie }));

  it.each<[string, (jar: CookieJar) => void]>([
    ["whose cookies have run out in the browser", () => travel(61 * MINUTE)],
    [
      "that has run out while the browser kept its cookies",
      (jar) => {
        const kept = (jar.headers().get("cookie") ?? "").split("; ");
        travel(61 * MINUTE);
        kept.forEach((cookie) => overwrite(jar, cookie));
      },
    ],
    ["that cannot be read", (jar) => overwrite(jar, "better-auth.session_data=damaged")],
    ["without its data", (jar) => overwrite(jar, "better-auth.session_data=; Max-Age=0")],
  ])("a sign-in over a session %s gives a session that works", async (_what, spoil) => {
    const jar = await signedIn();
    spoil(jar);
    expect(jar.names()).toContain("better-auth.session_token");

    await signIn(authModule.auth, jar);

    expect((await authModule.readStoredSession(jar.headers()))?.user.name).toBe("Test User");
    await runServerAction(jar, send);
    expect(received).toEqual([`Bearer ${newestToken()}`]);
  });

  it("a sign-in that fails leaves the open session as it is", async () => {
    const jar = await signedIn();
    const response = await authModule.auth.handler(
      new Request(`${APP_URL}/api/auth/callback/keycloak?error=access_denied&state=unknown`, {
        headers: jar.headers(),
      }),
    );
    jar.absorb(response.headers);
    await runServerAction(jar, send);
    expect(received).toEqual([`Bearer ${newestToken()}`]);
  });

  it("a link inside the app does not end a refused session, a full page load does", async () => {
    const jar = await signedInWithExpiredToken();
    keycloak.refuseRefresh = true;
    const read = async () => (await runServerAction(jar, tokens.readToken)).result;

    await openPage(jar, "empty");
    expect(await isRefusal(await read(), jar)).toBe(true);

    await openPage(jar);
    expect(await read()).toEqual({ kind: "noSession" });
  });
});
