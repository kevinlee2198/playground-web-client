import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => {
  const fetchMock = vi.fn<(url: string | URL, init: RequestInit) => Promise<Response>>();
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock };
});

import { $store, useSession } from "@/lib/auth-client";
import { signOutEverywhere } from "@/lib/sign-out";
import { isLeaving, setLeaving, useUnfinishedLogout } from "@/lib/who-is-here";

const SECOND = 1000;
const KEYCLOAK = "https://keycloak.test/logout?client_id=app";
const NOTE = "playground.signed-out.";
const RECENT_SEARCHES = "playground-recent-searches";
const LIBRARY_MESSAGE = "better-auth.message";
const ANSWER = { success: true, url: KEYCLOAK, redirect: true, subject: "a" };
const PERSON = { user: { id: "1" }, session: { id: "1" }, subject: "a" };

type Reply = () => Response | Promise<Response>;

const log: string[] = [];
const reload = vi.fn();
const reread = vi.fn();
let onSignOut: Reply;
let onGetSession: Reply;

const answers = () => Response.json(ANSWER);
const fails = () => new Response(null, { status: 500 });
const isLost = () => Promise.reject(new TypeError("Failed to fetch"));
const personIsHere = () => Response.json(PERSON);
const nobodyIsHere = () => Response.json(null);

const noted = () =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith(NOTE))
    .map((key) => key.slice(NOTE.length))
    .sort();
const signOutRequests = () => log.filter((entry) => entry === "/sign-out").length;

function untilAborted({ signal }: RequestInit) {
  return new Promise<Response>((_, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  log.length = 0;
  reload.mockClear();
  reread.mockClear();
  onSignOut = answers;
  onGetSession = personIsHere;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    const path = String(url).split("/api/auth")[1];
    log.push(path);
    return path === "/sign-out" ? onSignOut() : onGetSession();
  });
  vi.stubGlobal("location", {
    reload,
    set href(address: string) {
      log.push(`go to ${address}`);
    },
  });
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    const limit = new AbortController();
    setTimeout(() => limit.abort(new DOMException("Too late", "TimeoutError")), ms);
    return limit.signal;
  });
});

$store.listen("$sessionSignal", reread);

afterEach(() => {
  setLeaving(false);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the server answers", () => {
  it("the tab is leaving before the request is sent", async () => {
    onSignOut = () => {
      log.push(isLeaving() ? "leaving" : "not leaving");
      return answers();
    };

    expect(await signOutEverywhere("a")).toBe(true);

    expect(log.slice(0, 2)).toEqual(["/sign-out", "leaving"]);
  });

  it("the note is there before the request is sent", async () => {
    let notedBefore: string[] = [];
    onSignOut = () => {
      notedBefore = noted();
      return answers();
    };

    await signOutEverywhere("b");

    expect(notedBefore).toEqual(["b"]);
  });

  it("the note names the person of the answer and the one the bar showed, with the new time", async () => {
    onSignOut = () => {
      vi.setSystemTime(Date.now() + 3 * SECOND);
      return answers();
    };

    await signOutEverywhere("b");

    expect(noted()).toEqual(["a", "b"]);
    for (const subject of noted()) {
      expect(localStorage.getItem(NOTE + subject)).toBe(String(Date.now()));
    }
  });

  it("the note comes first, then the library's message, then the way to Keycloak", async () => {
    renderHook(useSession);
    await vi.advanceTimersByTimeAsync(0);
    log.length = 0;
    onSignOut = () => {
      const setItem = Storage.prototype.setItem;
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
        log.push(key);
        setItem.call(this, key, value);
      });
      return answers();
    };

    await signOutEverywhere("a");

    expect([...new Set(log)]).toEqual([
      "/sign-out",
      `${NOTE}a`,
      LIBRARY_MESSAGE,
      `go to ${KEYCLOAK}`,
    ]);
  });

  it("the request outlives the tab, and has ten seconds", async () => {
    await signOutEverywhere("a");

    const [, init] = fetchMock.mock.calls[0];
    expect(init).toMatchObject({ method: "POST", keepalive: true });
    expect(vi.mocked(AbortSignal.timeout).mock.calls).toEqual([[10 * SECOND]]);
    expect(init.signal).toBe(vi.mocked(AbortSignal.timeout).mock.results[0].value);
  });

  it("no time ends it: 30 seconds later the page hears Keycloak's address, and the tab is still leaving", async () => {
    const { result } = renderHook(useUnfinishedLogout);
    await signOutEverywhere("a");
    await vi.advanceTimersByTimeAsync(29 * SECOND);
    expect(result.current).toBeNull();

    await vi.advanceTimersByTimeAsync(1 * SECOND);
    await vi.waitFor(() => expect(result.current).toBe(KEYCLOAK));

    await vi.advanceTimersByTimeAsync(3600 * SECOND);
    expect(isLeaving()).toBe(true);
    expect(log.filter((entry) => entry.startsWith("go to"))).toHaveLength(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("the recent searches go", async () => {
    localStorage.setItem(RECENT_SEARCHES, '["alice"]');

    await signOutEverywhere("a");

    expect(localStorage.getItem(RECENT_SEARCHES)).toBeNull();
  });

  it("storage throws: the way to Keycloak is still taken", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No", "QuotaExceededError");
    });

    expect(await signOutEverywhere("a")).toBe(true);

    expect(log).toContain(`go to ${KEYCLOAK}`);
    expect(isLeaving()).toBe(true);
  });
});

describe("it does not work", () => {
  it.each<[string, Reply]>([
    ["the server fails", fails],
    ["the connection is lost, for which the client throws", isLost],
  ])("%s and the person is still here: told, and the note and the recent searches stay", async (_what, reply) => {
    onSignOut = reply;
    localStorage.setItem(RECENT_SEARCHES, '["alice"]');

    expect(await signOutEverywhere("a")).toBe(false);

    expect(signOutRequests()).toBe(1);
    expect(isLeaving()).toBe(false);
    expect(noted()).toEqual(["a"]);
    expect(localStorage.getItem(RECENT_SEARCHES)).toBe('["alice"]');
    expect(reread).toHaveBeenCalledOnce();
  });

  it("nobody can say who is here: told, and the note stays", async () => {
    onSignOut = isLost;
    onGetSession = isLost;

    expect(await signOutEverywhere("a")).toBe(false);

    expect(signOutRequests()).toBe(1);
    expect(isLeaving()).toBe(false);
    expect(noted()).toEqual(["a"]);
  });

  it("no answer for ten seconds: not leaving, and told", async () => {
    fetchMock.mockImplementation((url, init) =>
      String(url).endsWith("/sign-out") ? untilAborted(init) : Promise.resolve(personIsHere()),
    );
    const settled = vi.fn();
    const pressed = signOutEverywhere("a").then(settled);

    await vi.advanceTimersByTimeAsync(9 * SECOND);
    expect(isLeaving()).toBe(true);
    await vi.advanceTimersByTimeAsync(1 * SECOND);
    await pressed;

    expect(settled).toHaveBeenCalledExactlyOnceWith(false);
    expect(isLeaving()).toBe(false);
  });

  it("no answer to either question: twenty seconds at most", async () => {
    fetchMock.mockImplementation((_url, init) => untilAborted(init));
    const pressed = signOutEverywhere("a");

    await vi.advanceTimersByTimeAsync(20 * SECOND);

    expect(await pressed).toBe(false);
    expect(isLeaving()).toBe(false);
  });

  it("the answer was lost, nobody is here: asked once more", async () => {
    onSignOut = () => (signOutRequests() === 1 ? isLost() : answers());
    onGetSession = nobodyIsHere;

    expect(await signOutEverywhere("a")).toBe(true);

    expect(log).toEqual(["/sign-out", "/get-session", "/sign-out", `go to ${KEYCLOAK}`]);
    expect(isLeaving()).toBe(true);
  });

  it("the second request fails too: no longer leaving, the library reads again, and it is told", async () => {
    onSignOut = isLost;
    onGetSession = nobodyIsHere;

    expect(await signOutEverywhere("a")).toBe(false);

    expect(signOutRequests()).toBe(2);
    expect(isLeaving()).toBe(false);
    expect(reread).toHaveBeenCalledOnce();
    expect(noted()).toEqual(["a"]);
  });
});
