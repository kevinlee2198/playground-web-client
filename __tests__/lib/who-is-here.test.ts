import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, notify } = vi.hoisted(() => ({ getSession: vi.fn(), notify: vi.fn() }));

vi.mock("@/lib/auth-client", () => ({ getSession, $store: { notify } }));

import { isLeaving, mustLeave, noteSignOut } from "@/lib/who-is-here";

const NOBODY = { data: null, error: null };

function writtenByAnotherTab(write: () => void) {
  const before = { ...localStorage };
  write();
  for (const key of new Set([...Object.keys(before), ...Object.keys(localStorage)])) {
    const newValue = localStorage.getItem(key);
    if (newValue === (before[key] ?? null)) continue;
    window.dispatchEvent(
      new StorageEvent("storage", { key, newValue, storageArea: localStorage }),
    );
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  getSession.mockResolvedValue(NOBODY);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the note", () => {
  it("holds the person's id and a time, and nothing else", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);

    noteSignOut(["a", null, "a", "b"]);

    expect(JSON.stringify({ ...localStorage })).toBe(
      JSON.stringify({
        "playground.signed-out.a": "1800000000000",
        "playground.signed-out.b": "1800000000000",
      }),
    );
  });

  it("from another tab makes this one read", () => {
    writtenByAnotherTab(() => noteSignOut(["a"]));

    expect(notify.mock.calls).toEqual([["$sessionSignal"]]);
  });

  it("that goes in another tab does not make this one read, and nothing else that is written does", () => {
    noteSignOut(["a"]);

    writtenByAnotherTab(() => localStorage.clear());
    writtenByAnotherTab(() => localStorage.setItem("theme", "dark"));

    expect(notify).not.toHaveBeenCalled();
  });
});

describe("the recent searches", () => {
  const RECENT_SEARCHES = "playground-recent-searches";
  const signedIn = (subject: string) => ({ subject, session: { id: "1" } });

  it.each([
    ["go when another person is here", "a", "b", null],
    ["stay when the page's person is here", "a", "a", '["alice"]'],
    ["stay when a visitor has signed in", null, "a", '["alice"]'],
  ])("%s", async (_what, page, subject, left) => {
    localStorage.setItem(RECENT_SEARCHES, '["alice"]');
    const here = signedIn(subject);
    getSession.mockResolvedValue({ data: here, error: null });

    await mustLeave(page, here);

    expect(localStorage.getItem(RECENT_SEARCHES)).toBe(left);
  });
});

describe("a browser without storage", () => {
  it.each([
    [
      "that refuses every use",
      () => {
        for (const method of ["getItem", "setItem", "removeItem"] as const) {
          vi.spyOn(Storage.prototype, method).mockImplementation(() => {
            throw new DOMException("No", "SecurityError");
          });
        }
      },
    ],
    [
      "that has none",
      () => {
        vi.stubGlobal("localStorage", undefined);
        vi.stubGlobal("sessionStorage", undefined);
      },
    ],
  ])("%s: nothing is noted and nothing throws", async (_what, refuse) => {
    refuse();

    noteSignOut(["a"]);

    expect(await mustLeave("a", null)).toBe(false);
    expect(isLeaving()).toBe(false);
  });
});
