import { act, cleanup, fireEvent, screen, type RenderResult } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, notify, reload, goTo, held } = vi.hoisted(() => ({
  getSession: vi.fn(),
  notify: vi.fn(),
  reload: vi.fn(),
  goTo: vi.fn(),
  held: { session: {} as object, listeners: new Set<() => void>() },
}));

vi.mock("@/lib/auth-client", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    held.listeners.add(listener);
    return () => held.listeners.delete(listener);
  };
  const read = () => held.session;
  return {
    getSession,
    $store: { notify },
    signInWithKeycloak: vi.fn(),
    useSession: () => useSyncExternalStore(subscribe, read, read),
  };
});

import { renderWithMessages } from "../../helpers/render-with-messages";

type Here = { subject: string | null } | null;
type Module = typeof import("@/components/auth/page-person");
type WhoIsHere = typeof import("@/lib/who-is-here");

const SECOND = 1000;
const A: Here = { subject: "a" };
const B: Here = { subject: "b" };
const WITHOUT_ID: Here = { subject: null };
const NOBODY: Here = null;

let PagePerson: Module["PagePerson"];
let usePageSubject: Module["usePageSubject"];
let who: WhoIsHere;
let onServer: Here;

function hold(session: object) {
  held.session = session;
  held.listeners.forEach((listener) => listener());
}

const settled = (data: Here) => ({ data, error: null, isPending: false, isRefetching: false });
const reading = (data: Here) => ({
  data,
  error: null,
  isPending: data === null,
  isRefetching: true,
});

const holds = (data: Here) => act(async () => hold(settled(data)));
const reads = (data: Here) => act(async () => hold(reading(data)));
const failsToRead = (data: Here) =>
  act(async () => hold({ data, error: new Error("offline"), isPending: false, isRefetching: false }));

async function finds(here: Here) {
  onServer = here;
  await reads(here);
  await holds(here);
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function loadDocument() {
  vi.resetModules();
  ({ PagePerson, usePageSubject } = await import("@/components/auth/page-person"));
  who = await import("@/lib/who-is-here");
}

function page(subject: string | null, children: ReactNode = <p>the page</p>, session = "session") {
  return (
    <PagePerson key={subject ?? "nobody"} subject={subject}>
      <div data-session={session}>{children}</div>
    </PagePerson>
  );
}

async function open(subject: string | null, here: Here, children?: ReactNode) {
  onServer = here;
  held.session = settled(here);
  let view!: RenderResult;
  await act(async () => {
    view = renderWithMessages(page(subject, children));
  });
  return view;
}

async function loadAnew(subject: string | null, here: Here) {
  cleanup();
  who.setLeaving(false);
  await loadDocument();
  reload.mockClear();
  return open(subject, here);
}

function holdOurQuestion() {
  const answer = Promise.withResolvers<object>();
  getSession.mockReturnValueOnce(answer.promise);
  return (here: Here) => act(async () => answer.resolve({ data: here, error: null }));
}

function comeBackFromPageCache() {
  const event = new Event("pageshow");
  Object.defineProperty(event, "persisted", { value: true });
  window.dispatchEvent(event);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("location", {
    reload,
    set href(address: string) {
      goTo(address);
    },
  });
  getSession.mockImplementation(async () => ({ data: onServer, error: null }));
  await loadDocument();
});

afterEach(() => {
  who.setLeaving(false);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("whose page, and who is here", () => {
  it.each<[string, string | null, Here, boolean]>([
    ["A's page, A", "a", A, false],
    ["A's page, B", "a", B, true],
    ["A's page, nobody", "a", NOBODY, false],
    ["A's page, somebody without an id", "a", WITHOUT_ID, false],
    ["nobody's page, A", null, A, true],
    ["nobody's page, somebody without an id", null, WITHOUT_ID, true],
    ["nobody's page, nobody", null, NOBODY, false],
  ])("%s", async (_row, subject, here, isLoaded) => {
    await open(subject, here);

    expect(reload).toHaveBeenCalledTimes(isLoaded ? 1 : 0);
  });

  it("A's page, nobody, and A has pressed Sign Out", async () => {
    await open("a", A);
    who.noteSignOut(["a"]);

    await finds(NOBODY);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("A's page, nobody, and somebody else has pressed Sign Out", async () => {
    await open("a", A);
    who.noteSignOut(["b"]);

    await finds(NOBODY);

    expect(reload).not.toHaveBeenCalled();
  });
});

it("a session that ran out leaves the page alone", async () => {
  await open("a", A, <input aria-label="Name" />);
  const field = screen.getByLabelText<HTMLInputElement>("Name");
  field.value = "typed";

  await finds(NOBODY);

  expect(getSession).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Name")).toBe(field);
  expect(field.value).toBe("typed");
});

it("B is here: loaded anew, and no guard asks", async () => {
  reload.mockImplementation(() => expect(who.isLeaving()).toBe(true));

  await open("a", B);

  expect(reload).toHaveBeenCalledOnce();
  expect(who.isLeaving()).toBe(true);
});

it("a page that mounts after the Sign Out is loaded anew", async () => {
  who.noteSignOut(["a"]);

  await open("a", NOBODY);

  expect(reload).toHaveBeenCalledOnce();
});

it("what the browser held was older than the page: nothing is loaded, the bar follows", async () => {
  getSession.mockResolvedValue({ data: A, error: null });

  await open("a", B);

  expect(reload).not.toHaveBeenCalled();
  expect(notify.mock.calls).toEqual([["$sessionSignal"]]);
});

it("the bar is not asked again when it already shows what the answer says", async () => {
  await open("a", NOBODY);

  expect(getSession).toHaveBeenCalledOnce();
  expect(notify).not.toHaveBeenCalled();
});

describe("a read that fails", () => {
  it("decides nothing and removes no note", async () => {
    await open("a", A);
    who.noteSignOut(["a"]);
    vi.setSystemTime(Date.now() + 40 * SECOND);

    await reads(B);
    await failsToRead(B);

    expect(getSession).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    await finds(NOBODY);
    expect(reload).toHaveBeenCalledOnce();
  });

  it.each([
    ["an error", async () => ({ data: null, error: { status: 500 } })],
    ["a lost connection", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("our own question ends in %s: nothing is loaded", async (_what, answer) => {
    who.noteSignOut(["a"]);
    getSession.mockImplementation(answer);

    await open("a", NOBODY);

    expect(getSession).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it("our own question has ten seconds", async () => {
    const limit = vi.spyOn(AbortSignal, "timeout");

    await open("a", NOBODY);

    expect(limit).toHaveBeenCalledExactlyOnceWith(10 * SECOND);
    expect(getSession).toHaveBeenCalledExactlyOnceWith({
      fetchOptions: { signal: limit.mock.results[0].value },
    });
  });
});

it("nothing is compared before the library has an answer, or while it reads", async () => {
  onServer = B;
  held.session = { data: null, error: null, isPending: true, isRefetching: false };
  await act(async () => {
    renderWithMessages(page("a"));
  });
  await reads(B);
  expect(getSession).not.toHaveBeenCalled();

  await holds(B);

  expect(reload).toHaveBeenCalledOnce();
});

describe("the same load is not made over and over", () => {
  it("loaded anew because A came; A signs out two seconds later: loaded anew again", async () => {
    await open(null, A);
    expect(reload).toHaveBeenCalledOnce();
    await loadAnew("a", A);
    await pass(2 * SECOND);
    who.noteSignOut(["a"]);

    await finds(NOBODY);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("a comparison that was content in between allows the same load at once", async () => {
    await open(null, A);
    await loadAnew(null, NOBODY);

    await finds(A);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("the same mismatch right after our own load: not again; ten seconds later once more, then no more", async () => {
    await open(null, A);
    expect(reload).toHaveBeenCalledOnce();

    await loadAnew(null, A);
    await pass(9 * SECOND);
    expect(reload).not.toHaveBeenCalled();
    await pass(1 * SECOND);
    expect(reload).toHaveBeenCalledOnce();

    await loadAnew(null, A);
    await pass(60 * SECOND);
    await finds(A);
    expect(reload).not.toHaveBeenCalled();
  });

  it("another mismatch loads at once", async () => {
    await open(null, A);
    await loadAnew(null, B);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("put back by the browser: again", async () => {
    await open(null, A);
    await loadAnew(null, A);
    expect(reload).not.toHaveBeenCalled();

    comeBackFromPageCache();
    expect(notify).toHaveBeenCalledWith("$sessionSignal");
    await finds(A);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("put back by the browser after our own load: it is no longer leaving", async () => {
    await open(null, A);
    expect(who.isLeaving()).toBe(true);

    comeBackFromPageCache();

    expect(who.isLeaving()).toBe(false);
  });

  it("our own reload did not happen: 30 seconds later the tab compares again", async () => {
    await open(null, A);
    notify.mockImplementation(() => {
      hold(reading(A));
      queueMicrotask(() => hold(settled(A)));
    });

    await pass(29 * SECOND);
    expect(who.isLeaving()).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
    await pass(1 * SECOND);
    expect(reload).toHaveBeenCalledTimes(2);

    await pass(120 * SECOND);
    expect(who.isLeaving()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("a load dated in the future holds the next one back for ten seconds at most", async () => {
    await open(null, A);
    vi.setSystemTime(Date.now() - 3600 * SECOND);
    await loadAnew(null, A);
    expect(reload).not.toHaveBeenCalled();

    await pass(10 * SECOND);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("an ordinary page load after our own removes no entry and starts no read", async () => {
    await open(null, A);
    await loadAnew(null, A);
    notify.mockClear();

    window.dispatchEvent(new Event("pageshow"));

    expect(sessionStorage).toHaveLength(1);
    expect(notify).not.toHaveBeenCalled();
    await finds(A);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("a load that cannot be written down", () => {
  const outOfDate = () => screen.queryByRole("region", { name: "This page is out of date." });

  function refuseToWrite() {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("No", "QuotaExceededError");
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<[string, string | null, Here]>([
    ["A's page, B here", "a", B],
    ["nobody's page, a person here", null, A],
  ])("%s: nothing is loaded, the page is off the screen, and the button loads it", async (_row, subject, here) => {
    refuseToWrite();

    await open(subject, here);

    expect(getSession).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    expect(who.isLeaving()).toBe(false);
    expect(screen.queryByText("the page")).not.toBeInTheDocument();
    expect(outOfDate()).toHaveAttribute("data-slot", "page-out-of-date");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(reload).toHaveBeenCalledOnce();
  });

  it("the entry cannot be written when the load falls due: one question, then none", async () => {
    await open(null, A);
    await loadAnew(null, A);
    getSession.mockClear();
    refuseToWrite();

    await pass(60 * SECOND);

    expect(getSession).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    expect(outOfDate()).toBeInTheDocument();
  });
});

describe("the note of a Sign Out", () => {
  const isNoted = async () => {
    reload.mockClear();
    await finds(NOBODY);
    return reload.mock.calls.length === 1;
  };

  it("A, held by the browser while a new read runs, does not remove the note", async () => {
    await open("a", A);
    who.noteSignOut(["a"]);
    vi.setSystemTime(Date.now() + 40 * SECOND);

    await reads(A);
    expect(getSession).not.toHaveBeenCalled();

    expect(await isNoted()).toBe(true);
  });

  it("an answer 'A' to a question asked before the note does not remove it", async () => {
    const answers = holdOurQuestion();
    await open("a", NOBODY);
    who.noteSignOut(["a"]);
    vi.setSystemTime(Date.now() + 40 * SECOND);

    await answers(A);

    expect(await isNoted()).toBe(true);
  });

  it("an answer 'A' to a question asked in the 30 seconds after it does not remove it", async () => {
    who.noteSignOut(["a"]);
    await pass(29 * SECOND);
    getSession.mockResolvedValueOnce({ data: A, error: null });
    await open("a", NOBODY);
    expect(getSession).toHaveBeenCalledOnce();

    expect(await isNoted()).toBe(true);
  });

  it("30 seconds after a Sign Out that did not happen the open page asks and the note goes; a session that runs out later is left alone", async () => {
    await open("a", A);
    who.noteSignOut(["a"]);
    await finds(A);
    await pass(29 * SECOND);
    expect(getSession).not.toHaveBeenCalled();

    await pass(1 * SECOND);
    expect(getSession).toHaveBeenCalledOnce();
    await pass(300 * SECOND);
    expect(getSession).toHaveBeenCalledOnce();

    expect(await isNoted()).toBe(false);
  });

  it("an old note is asked about at once", async () => {
    who.noteSignOut(["a"]);
    await pass(31 * SECOND);

    await open("a", A);

    expect(getSession).toHaveBeenCalledOnce();
    expect(await isNoted()).toBe(false);
  });

  it("an old note that nobody can answer for stays until the next look", async () => {
    who.noteSignOut(["a"]);
    await pass(31 * SECOND);
    getSession.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await open("a", A);
    await pass(300 * SECOND);
    expect(getSession).toHaveBeenCalledOnce();

    await finds(A);
    expect(getSession).toHaveBeenCalledTimes(2);
    expect(await isNoted()).toBe(false);
  });

  it("a note dated in the future is asked about within 30 seconds", async () => {
    who.noteSignOut(["a"]);
    vi.setSystemTime(Date.now() - 3600 * SECOND);

    await open("a", A);
    await pass(30 * SECOND);

    expect(getSession).toHaveBeenCalledOnce();
    expect(await isNoted()).toBe(false);
  });
});

describe("the page goes", () => {
  it("the person follows a link while the question is on its way: the new page is not loaded anew", async () => {
    const answers = holdOurQuestion();
    const { rerender } = await open(null, A);

    await act(async () => rerender(page("a")));
    await answers(A);

    expect(reload).not.toHaveBeenCalled();
  });

  it("before the timer of the note fires: nothing is asked and nothing is loaded", async () => {
    const { unmount } = await open("a", A);
    who.noteSignOut(["a"]);
    await finds(A);
    onServer = NOBODY;

    unmount();
    await pass(60 * SECOND);

    expect(getSession).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("before the timer of the load fires: nothing is asked and nothing is loaded", async () => {
    await open(null, A);
    const { unmount } = await loadAnew(null, A);
    getSession.mockClear();

    unmount();
    await pass(60 * SECOND);

    expect(getSession).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("while the tab is leaving", () => {
  it("neither timer asks", async () => {
    await open("a", A);
    who.noteSignOut(["a"]);
    await finds(A);
    onServer = NOBODY;

    who.setLeaving(true);
    await pass(60 * SECOND);

    expect(getSession).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("nobody and the note do not load it anew", async () => {
    await open("a", A);
    who.setLeaving(true);
    who.noteSignOut(["a"]);

    await finds(NOBODY);

    expect(getSession).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("an answer that comes only then loads nothing", async () => {
    const answers = holdOurQuestion();
    await open("a", B);

    who.setLeaving(true);
    await answers(B);

    expect(reload).not.toHaveBeenCalled();
  });
});

describe("the way to Keycloak is open", () => {
  const KEYCLOAK = "https://keycloak.test/logout?client_id=app";
  const signingOut = () => screen.queryByRole("region", { name: "Signing you out…" });

  async function pressSignOut() {
    const view = await open("a", A);
    act(() => {
      who.setLeaving(true);
      who.noteSignOut(["a"]);
      who.expectLogout(KEYCLOAK);
    });
    await finds(NOBODY);
    return view;
  }

  it("still here 30 seconds after the answer: the page is off the screen, nothing was loaded, and the button goes to Keycloak's address", async () => {
    await pressSignOut();
    await pass(29 * SECOND);
    expect(screen.getByText("the page")).toBeInTheDocument();
    expect(signingOut()).not.toBeInTheDocument();

    await pass(1 * SECOND);

    expect(screen.queryByText("the page")).not.toBeInTheDocument();
    expect(signingOut()).toHaveAttribute("data-slot", "signing-out");
    expect(screen.getByRole("heading", { level: 1, name: "Signing you out…" })).toBeInTheDocument();
    expect(goTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(goTo.mock.calls).toEqual([[KEYCLOAK]]);
    await pass(600 * SECOND);
    await finds(NOBODY);
    expect(who.isLeaving()).toBe(true);
    expect(signingOut()).toBeInTheDocument();
    expect(getSession).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("the focus moves to the title, although nothing had it", async () => {
    await pressSignOut();
    expect(document.body).toHaveFocus();

    await pass(30 * SECOND);

    expect(screen.getByRole("heading", { name: "Signing you out…" })).toHaveFocus();
  });

  it.each([
    ["before", 5],
    ["after", 35],
  ])("put back by the browser %s the 30 seconds are over: no longer leaving", async (_when, seconds) => {
    await pressSignOut();
    await pass(seconds * SECOND);
    getSession.mockResolvedValue({ data: null, error: { status: 500 } });

    act(comeBackFromPageCache);
    await pass(60 * SECOND);

    expect(who.isLeaving()).toBe(false);
    expect(signingOut()).not.toBeInTheDocument();
  });

  it("a load of our own that hangs does not cut the way short", async () => {
    await open(null, A);
    act(() => {
      who.setLeaving(true);
      who.expectLogout(KEYCLOAK);
    });

    await pass(60 * SECOND);

    expect(who.isLeaving()).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("what stays in the page", () => {
  it("A signs in again and an action renders the page: the text stays", async () => {
    const { rerender } = await open("a", A, <input aria-label="Name" />);
    screen.getByLabelText<HTMLInputElement>("Name").value = "typed";

    await act(async () => rerender(page("a", <input aria-label="Name" />, "new session")));

    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("typed");
  });

  it("A's text is not in the page when it is rendered for B", async () => {
    const { rerender } = await open("a", A, <input aria-label="Name" />);
    screen.getByLabelText<HTMLInputElement>("Name").value = "typed";

    await act(async () => rerender(page("b", <input aria-label="Name" />)));

    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("");
  });
});

it("`focus` asks on a page of a person, not on a visitor's", async () => {
  const { rerender } = await open("a", A);
  window.dispatchEvent(new Event("focus"));
  expect(notify.mock.calls).toEqual([["$sessionSignal"]]);

  onServer = NOBODY;
  await holds(NOBODY);
  await act(async () => rerender(page(null)));
  notify.mockClear();
  window.dispatchEvent(new Event("focus"));

  expect(notify).not.toHaveBeenCalled();
});

it("tells the components of the page whose page it is", async () => {
  const Subject = () => <output>{usePageSubject() ?? "nobody"}</output>;

  const { rerender } = await open("a", A, <Subject />);
  expect(screen.getByRole("status")).toHaveTextContent("a");

  await holds(NOBODY);
  await act(async () => rerender(page(null, <Subject />)));
  expect(screen.getByRole("status")).toHaveTextContent("nobody");

  await act(async () => rerender(<Subject />));
  expect(screen.getByRole("status")).toHaveTextContent("nobody");
});
