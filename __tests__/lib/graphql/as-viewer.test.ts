// @vitest-environment node
import "next/dist/server/node-environment-baseline";
import { isDeepStrictEqual } from "node:util";
import { isDynamicServerError } from "next/dist/client/components/hooks-server-context";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/lib/graphql/access-token";
import { startKeycloakStub, type KeycloakStub } from "../../../tests/fixtures/keycloak-stub";
import {
  createCookieJar,
  createSignedInJar,
  dropAccountCookie,
  loadAuth,
  MINUTE,
  mixTwoPeople,
  resetKeycloak,
  signOut,
  travel,
  type AuthModule,
  type CookieJar,
} from "../../helpers/keycloak-auth";
import { runPageRender, runServerAction, runStaticGeneration } from "../../helpers/next-request";
import { RENDER_STOPS } from "../../helpers/render-stops";

let keycloak: KeycloakStub;
let authModule: AuthModule;
let asViewer: typeof import("@/lib/graphql/as-viewer").asViewer;

const signedIn = () => createSignedInJar(authModule.auth);

async function signedInWithoutAccount() {
  const jar = await signedIn();
  dropAccountCookie(jar);
  return jar;
}

beforeAll(async () => {
  keycloak = await startKeycloakStub();
  authModule = await loadAuth(keycloak);
  ({ asViewer } = await import("@/lib/graphql/as-viewer"));
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "warn").mockImplementation(() => {});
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

async function viewerIn(jar: CookieJar) {
  const run = vi.fn(async (_viewer: Viewer | null) => "the page");
  const { result } = await runPageRender(jar.headers(), () => asViewer(run));
  expect(run).toHaveBeenCalledOnce();
  const viewer = run.mock.calls[0][0];
  expect(isDeepStrictEqual(result, { kind: "asked", viewer, value: "the page" })).toBe(true);
  return viewer;
}

describe("asViewer", () => {
  it.each([
    ["a person is the viewer", 0],
    ["an outage does not turn a person into a visitor", 5 * MINUTE],
  ])("%s, by subject, session and name only", async (_what, age) => {
    const jar = await signedIn();
    travel(age);
    const stored = await authModule.readStoredSession(jar.headers());

    const viewer = await viewerIn(jar);

    expect(
      isDeepStrictEqual(viewer, {
        subject: stored?.subject,
        session: stored?.session,
        name: "Test User",
      }),
    ).toBe(true);
  });

  it.each<[string, () => Promise<CookieJar>]>([
    ["a visitor", async () => createCookieJar()],
    [
      "an idle hour",
      async () => {
        const jar = await signedIn();
        travel(61 * MINUTE);
        return jar;
      },
    ],
    [
      "someone who signed out",
      async () => {
        const jar = await signedIn();
        await signOut(authModule.auth, jar);
        return jar;
      },
    ],
    ["a session without its account cookie", signedInWithoutAccount],
    ["a session with another person's account cookie", () => mixTwoPeople(authModule, keycloak)],
  ])("%s is nobody", async (_who, open) => {
    expect((await viewerIn(await open())) === null).toBe(true);
  });

  it("a session refused outside a render is nobody too", async () => {
    const jar = await signedInWithoutAccount();

    const { result } = await runServerAction(jar, () => asViewer(async (viewer) => viewer === null));

    expect(isDeepStrictEqual(result, { kind: "asked", viewer: null, value: true })).toBe(true);
  });

  it("an unreadable session runs nothing", async () => {
    const jar = await signedIn();
    vi.spyOn(authModule.auth.api, "readStored").mockRejectedValue(new Error("broken"));
    const run = vi.fn();

    const { result } = await runPageRender(jar.headers(), () => asViewer(run));

    expect(isDeepStrictEqual(result, { kind: "unreadable" })).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });

  it.each(RENDER_STOPS)("lets %s pass as the same object", async (_what, stop) => {
    const thrown = await runPageRender(new Headers(), () =>
      asViewer(() => Promise.reject(stop)),
    ).catch((error: unknown) => error);

    expect(thrown).toBe(stop);
  });

  it("does not answer during static generation", async () => {
    const run = vi.fn();
    const thrown = await runStaticGeneration(() => asViewer(run)).catch((error: unknown) => error);

    expect(isDynamicServerError(thrown)).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });
});
