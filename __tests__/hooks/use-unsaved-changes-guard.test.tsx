import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import messages from "../../messages/en.json";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { confirmNavigation } from "@/lib/navigation-guard";
import { setLeaving } from "@/lib/who-is-here";

const push = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }));

const gamesHref = "/en/games?sort=new#top";
const go = vi.fn();

function Harness({ dirty }: { dirty: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard({ dirty, formRef });
  return (
    <>
      <header>
        <h1>Playground</h1>
      </header>
      <main>
        <h1 tabIndex={-1}>Create Game</h1>
        <form
          ref={formRef}
          onInputCapture={guard.onUserInput}
          onChangeCapture={guard.onUserInput}
          onClickCapture={guard.onUserInput}
        >
          <input aria-label="Name" />
        </form>
        <a href={gamesHref}>Games</a>
        <a href="#main-content">Skip</a>
        <button type="button" onClick={() => guard.confirmNavigation(go)}>
          Navigate
        </button>
        <button type="button" onClick={() => void guard.release()}>
          Release
        </button>
        {guard.dialog}
      </main>
    </>
  );
}

function LinkHarness(props: ComponentProps<"a">) {
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard({ dirty: true, formRef });
  return (
    <main>
      <form ref={formRef}>
        <input aria-label="Name" />
      </form>
      <a {...props}>Target</a>
      {guard.dialog}
    </main>
  );
}

function VanishingOpenerHarness() {
  const formRef = useRef<HTMLFormElement>(null);
  const guard = useUnsavedChangesGuard({ dirty: true, formRef });
  const [menuOpen, setMenuOpen] = useState(true);
  return (
    <main>
      <h1 tabIndex={-1}>Create Game</h1>
      <form ref={formRef}>
        <input aria-label="Name" />
      </form>
      {menuOpen ? (
        <button
          type="button"
          onClick={() => {
            confirmNavigation(go);
            setMenuOpen(false);
          }}
        >
          Sign Out
        </button>
      ) : null}
      {guard.dialog}
    </main>
  );
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

function renderArmedGuardHook() {
  return renderHook(() => useUnsavedChangesGuard({ dirty: true, formRef: { current: null } }), { wrapper });
}

function renderHarness(dirty: boolean) {
  const view = render(<Harness dirty={dirty} />, { wrapper });
  function setDirty(next: boolean) {
    view.rerender(<Harness dirty={next} />);
  }
  return { ...view, setDirty };
}

function isArmed(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function clickLink(name: string, init?: MouseEventInit): boolean {
  const link = screen.getByRole("link", { name });
  let prevented = false;
  link.addEventListener(
    "click",
    (event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  fireEvent.click(link, init);
  return prevented;
}

function findDialog() {
  return screen.findByRole("alertdialog", { name: "Discard this game?" });
}

async function expectDialogGone() {
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
}

function nextPopstate() {
  return new Promise<void>((resolve) => window.addEventListener("popstate", () => resolve(), { once: true }));
}

async function untilPopstate(move: () => void) {
  const pop = nextPopstate();
  await act(async () => {
    move();
    await pop;
  });
}

function browserBack() {
  return untilPopstate(() => window.history.back());
}

function browserForward() {
  return untilPopstate(() => window.history.forward());
}

async function browserBackAndOneMorePop() {
  const pop = nextPopstate();
  let next = Promise.resolve();
  await act(async () => {
    window.history.back();
    await pop;
    next = nextPopstate();
  });
  await Promise.race([next, new Promise((resolve) => setTimeout(resolve, 1000))]);
}

function nextMacrotask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function popstateListeners(spy: { mock: { calls: unknown[][] } }) {
  return spy.mock.calls.filter(([type]) => type === "popstate").map(([, listener]) => listener);
}

function blurActiveElement() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function nameInput() {
  return screen.getByRole("textbox", { name: "Name" });
}

function stripMark() {
  window.history.replaceState({ __NA: true, tree: "rewritten" }, "", window.location.href);
}

function fakeScrollRestoration(get: () => ScrollRestoration, set: (mode: ScrollRestoration) => void) {
  Object.defineProperty(window.history, "scrollRestoration", { configurable: true, get, set });
}

function removeFakeScrollRestoration() {
  Reflect.deleteProperty(window.history, "scrollRestoration");
}

function recordScrollModes(modes: ScrollRestoration[]) {
  fakeScrollRestoration(
    () => modes.at(-1) ?? "auto",
    (mode) => {
      modes.push(mode);
    },
  );
}

function fakeScrollModesPerEntry() {
  const entryModes = new Map<string, ScrollRestoration>();
  const entryKey = () => `${window.location.href} ${JSON.stringify(window.history.state)}`;
  fakeScrollRestoration(
    () => entryModes.get(entryKey()) ?? "auto",
    (mode) => {
      entryModes.set(entryKey(), mode);
    },
  );
  return { entryModes, entryKey };
}

function waitForAnyFurtherBack() {
  return new Promise((resolve) => setTimeout(resolve, 100));
}

beforeEach(() => {
  push.mockReset();
  go.mockReset();
  window.history.pushState({ __NA: true }, "", "/en/before");
  window.history.pushState({ __NA: true, tree: "game" }, "", "/en/game");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("links, chrome and reload", () => {
  it("asks no question while the tab is leaving, and asks again when it stayed", () => {
    renderHarness(true);
    expect(isArmed()).toBe(true);

    setLeaving(true);
    expect(isArmed()).toBe(false);

    setLeaving(false);
    expect(isArmed()).toBe(true);
  });

  it("does not arm while clean: beforeunload passes, links pass, confirmNavigation calls go at once", () => {
    renderHarness(false);

    expect(isArmed()).toBe(false);
    expect(clickLink("Games")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Navigate" }));

    expect(go).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("arms while dirty and disarms when clean again", () => {
    const { setDirty } = renderHarness(false);

    setDirty(true);
    expect(isArmed()).toBe(true);

    setDirty(false);
    expect(isArmed()).toBe(false);
  });

  it("asks before an in-app link and keeps the page; Keep Editing returns focus to the H1 when nothing had focus", async () => {
    renderHarness(true);
    const heading = screen.getByRole("heading", { name: "Create Game" });

    expect(clickLink("Games")).toBe(true);
    await findDialog();
    fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));

    await expectDialogGone();
    expect(push).not.toHaveBeenCalled();
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("Discard after a link releases, then pushes the path without the locale", async () => {
    renderHarness(true);

    clickLink("Games");
    await findDialog();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/games?sort=new#top"));
    expect(push).toHaveBeenCalledTimes(1);
    expect(isArmed()).toBe(false);
  });

  it.each<[string, ComponentProps<"a">, MouseEventInit | undefined]>([
    ["a hash-only link", { href: "#main-content" }, undefined],
    ["a link to the same page", { href: "/en/game" }, undefined],
    ["a link to the same page with a hash", { href: "/en/game#top" }, undefined],
    ["a link to another origin", { href: "https://example.com/en/games" }, undefined],
    ["a link outside the locale", { href: "/api/health" }, undefined],
    ["a link opening a new tab", { href: "/en/games", target: "_blank" }, undefined],
    ["a download link", { href: "/en/games", download: "" }, undefined],
    ["a click with the meta key", { href: "/en/games" }, { metaKey: true }],
    ["a click with the ctrl key", { href: "/en/games" }, { ctrlKey: true }],
    ["a click with the shift key", { href: "/en/games" }, { shiftKey: true }],
    ["a click with the alt key", { href: "/en/games" }, { altKey: true }],
    ["a middle click", { href: "/en/games" }, { button: 1 }],
  ])("does not intercept %s", (_label, props, init) => {
    render(<LinkHarness {...props} />, { wrapper });

    expect(clickLink("Target", init)).toBe(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does not intercept a link click that an earlier listener already prevented", () => {
    render(<LinkHarness href="/en/games" />, { wrapper });
    const preventEarlier = (event: MouseEvent) => event.preventDefault();
    window.addEventListener("click", preventEarlier, true);

    try {
      clickLink("Target");
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    } finally {
      window.removeEventListener("click", preventEarlier, true);
    }
  });

  it("asks before confirmNavigation from the shared registry, and Discard calls go once", async () => {
    renderHarness(true);

    act(() => confirmNavigation(go));
    await findDialog();
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    await expectDialogGone();
  });

  it("the shared registry's confirmNavigation calls go at once on a clean form and after release", async () => {
    const { setDirty } = renderHarness(false);

    act(() => confirmNavigation(go));

    expect(go).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    setDirty(true);
    fireEvent.input(nameInput());
    const pop = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    await pop;

    act(() => confirmNavigation(go));

    expect(go).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before its own confirmNavigation, and Discard calls go once", async () => {
    renderHarness(true);

    fireEvent.click(screen.getByRole("button", { name: "Navigate" }));
    await findDialog();
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    await expectDialogGone();
  });

  it("Discard pressed twice leaves only once", async () => {
    renderHarness(true);

    fireEvent.click(screen.getByRole("button", { name: "Navigate" }));
    await findDialog();
    const discard = screen.getByRole("button", { name: "Discard" });
    fireEvent.click(discard);
    fireEvent.click(discard);

    await waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    await nextMacrotask();
    expect(go).toHaveBeenCalledTimes(1);
    await expectDialogGone();
  });

  it("Keep Editing returns focus to the opener; Discard leaves it alone", async () => {
    renderHarness(true);
    const heading = screen.getByRole("heading", { name: "Create Game" });
    const navigate = screen.getByRole("button", { name: "Navigate" });

    navigate.focus();
    fireEvent.click(navigate);
    await findDialog();
    await waitFor(() => expect(screen.getByRole("button", { name: "Keep Editing" })).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
    await waitFor(() => expect(navigate).toHaveFocus());

    fireEvent.click(navigate);
    await findDialog();
    const keepEditing = screen.getByRole("button", { name: "Keep Editing" });
    await waitFor(() => expect(keepEditing).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() => expect(go).toHaveBeenCalledTimes(1));
    await expectDialogGone();
    expect(navigate).not.toHaveFocus();
    expect(heading).not.toHaveFocus();
  });

  it("Keep Editing focuses the H1 when the opener has left the document", async () => {
    render(<VanishingOpenerHarness />, { wrapper });
    const heading = screen.getByRole("heading", { name: "Create Game" });
    const signOut = screen.getByRole("button", { name: "Sign Out" });

    signOut.focus();
    fireEvent.click(signOut);
    await findDialog();
    const keepEditing = screen.getByRole("button", { name: "Keep Editing" });
    await waitFor(() => expect(keepEditing).toHaveFocus());
    expect(signOut).not.toBeInTheDocument();
    fireEvent.click(keepEditing);

    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("release disarms: beforeunload passes, links pass and confirmNavigation calls go at once", async () => {
    renderHarness(true);

    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    await waitFor(() => expect(isArmed()).toBe(false));

    expect(clickLink("Games")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Navigate" }));
    expect(go).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("unregisters on unmount", () => {
    const { unmount } = renderHarness(true);

    unmount();
    act(() => confirmNavigation(go));

    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe("browser Back", () => {
  it("pushes nothing on mount and one marked entry on the first input, keeping Next's state", () => {
    const length = window.history.length;
    renderHarness(true);

    expect(window.history.length).toBe(length);
    fireEvent.input(nameInput());
    fireEvent.input(nameInput());

    expect(window.history.length).toBe(length + 1);
    expect(window.history.state).toEqual({ __NA: true, tree: "game", __pgGuard: expect.any(String) });
    expect(window.location.pathname).toBe("/en/game");
  });

  it("after the first input, later input, change and click write nothing to history", () => {
    renderHarness(true);
    fireEvent.input(nameInput());
    const pushState = vi.spyOn(window.history, "pushState");
    const replaceState = vi.spyOn(window.history, "replaceState");

    fireEvent.input(nameInput());
    fireEvent.change(nameInput(), { target: { value: "a" } });
    fireEvent.click(nameInput());

    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it("Back while armed asks; Keep Editing pushes the marked entry again and focuses the H1", async () => {
    renderHarness(true);
    const heading = screen.getByRole("heading", { name: "Create Game" });

    fireEvent.click(nameInput());
    blurActiveElement();
    await browserBack();
    await findDialog();
    const keepEditing = screen.getByRole("button", { name: "Keep Editing" });
    await waitFor(() => expect(keepEditing).toHaveFocus());
    fireEvent.click(keepEditing);

    await expectDialogGone();
    expect(typeof window.history.state.__pgGuard).toBe("string");
    await waitFor(() => expect(heading).toHaveFocus());

    await browserBack();

    await findDialog();
    expect(window.location.pathname).toBe("/en/game");
  });

  it("Discard after Back goes back once more, to the page before the form, and pushes nothing", async () => {
    renderHarness(true);
    fireEvent.input(nameInput());
    const pushState = vi.spyOn(window.history, "pushState");

    await browserBack();
    await findDialog();
    const pop = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await pop;

    expect(window.location.pathname).toBe("/en/before");
    expect(pushState).not.toHaveBeenCalled();
    expect(isArmed()).toBe(false);
  });

  it("Back while clean passes through in one press", async () => {
    renderHarness(false);
    fireEvent.click(nameInput());
    const back = vi.spyOn(window.history, "back");

    await browserBackAndOneMorePop();

    expect(window.location.pathname).toBe("/en/before");
    expect(back).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("a clean form that reaches its marked entry by Forward passes Back through in one press", async () => {
    const first = renderHarness(false);
    fireEvent.click(nameInput());
    first.unmount();
    await browserBack();
    renderHarness(false);
    const back = vi.spyOn(window.history, "back");
    await browserForward();
    await nextMacrotask();
    await nextMacrotask();

    expect(back).not.toHaveBeenCalled();
    expect(typeof window.history.state.__pgGuard).toBe("string");
    const length = window.history.length;
    fireEvent.input(nameInput());
    expect(window.history.length).toBe(length);

    await browserBackAndOneMorePop();

    expect(back).toHaveBeenCalledTimes(2);
    expect(window.location.pathname).toBe("/en/before");
  });

  it("mounted again on this document's marked entry, Back while armed asks", async () => {
    const first = renderHarness(false);
    fireEvent.click(nameInput());
    first.unmount();
    renderHarness(true);
    const length = window.history.length;

    fireEvent.input(nameInput());
    expect(window.history.length).toBe(length);
    await browserBack();

    await findDialog();
  });

  it("mounted on this document's marked entry, release pops it once", async () => {
    const first = renderHarness(false);
    fireEvent.click(nameInput());
    first.unmount();
    renderHarness(true);
    const back = vi.spyOn(window.history, "back");

    const pop = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    expect(back).toHaveBeenCalledTimes(1);
    await pop;
    await nextMacrotask();

    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/en/game");
    expect(window.history.state.__pgGuard).toBeUndefined();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("a form that mounts clean and turns dirty asks on Back", async () => {
    const { setDirty } = renderHarness(false);
    fireEvent.input(nameInput());
    setDirty(true);

    await browserBack();

    await findDialog();
  });

  it("a mark left by another document is not this form's entry: input pushes a new one", () => {
    window.history.replaceState({ __NA: true, tree: "game", __pgGuard: "another-document" }, "", "/en/game");
    renderHarness(true);
    const length = window.history.length;

    fireEvent.input(nameInput());

    expect(window.history.length).toBe(length + 1);
    expect(window.history.state.__pgGuard).not.toBe("another-document");
  });

  it("on an entry whose state is null, as a browser gives the skip link's entry, input pushes and Back asks", async () => {
    window.history.pushState(null, "", "/en/game#main-content");
    renderHarness(true);
    const length = window.history.length;

    fireEvent.input(nameInput());

    expect(window.history.length).toBe(length + 1);
    expect(window.history.state).toEqual({ __NA: true, __pgGuard: expect.any(String) });
    await browserBack();
    await findDialog();
  });

  it("a freshly loaded module marks its entry with a different token", async () => {
    const first = renderArmedGuardHook();
    act(() => first.result.current.onUserInput());
    const firstMark = window.history.state.__pgGuard;
    first.unmount();
    vi.resetModules();
    const fresh = await import("@/hooks/use-unsaved-changes-guard");
    const intl = await import("next-intl");
    function freshWrapper({ children }: { children: ReactNode }) {
      return (
        <intl.NextIntlClientProvider locale="en" messages={messages}>
          {children}
        </intl.NextIntlClientProvider>
      );
    }
    const { result } = renderHook(() => fresh.useUnsavedChangesGuard({ dirty: true, formRef: { current: null } }), {
      wrapper: freshWrapper,
    });
    const length = window.history.length;

    act(() => result.current.onUserInput());

    expect(window.history.length).toBe(length + 1);
    expect(typeof window.history.state.__pgGuard).toBe("string");
    expect(window.history.state.__pgGuard).not.toBe(firstMark);
  });

  it("after a reload, Back onto the entry that carries the old document's mark still asks", async () => {
    window.history.replaceState({ __NA: true, tree: "game", __pgGuard: "another-document" }, "", "/en/game");
    renderHarness(true);
    fireEvent.input(nameInput());

    await browserBack();

    await findDialog();
  });

  it("release pops the marked entry once and the pop neither asks nor goes back again", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    const back = vi.spyOn(window.history, "back");

    const pop = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    await pop;
    await nextMacrotask();

    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/en/game");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("release resolves after 1,000 ms when no popstate arrives", async () => {
    const { result } = renderArmedGuardHook();
    act(() => result.current.onUserInput());
    vi.useFakeTimers();
    vi.spyOn(window.history, "back").mockImplementation(() => {});
    const resolved = vi.fn();

    act(() => {
      void result.current.release().then(resolved);
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(resolved).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toHaveBeenCalled();
  });

  it("release resolves when its pop lands, not on the timer", async () => {
    const { result } = renderArmedGuardHook();
    act(() => result.current.onUserInput());
    const resolved = vi.fn();
    const pop = nextPopstate();

    act(() => {
      void result.current.release().then(resolved);
    });
    await pop;
    await nextMacrotask();

    expect(resolved).toHaveBeenCalled();
  });

  it("release removes its popstate listener once its pop lands", async () => {
    const { result, unmount } = renderArmedGuardHook();
    act(() => result.current.onUserInput());
    const pop = nextPopstate();
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");

    act(() => {
      void result.current.release();
    });
    await pop;
    await nextMacrotask();
    unmount();

    const removed = popstateListeners(remove);
    expect(popstateListeners(add).filter((listener) => !removed.includes(listener))).toEqual([]);
  });

  it("release clears its timer once its pop lands", async () => {
    const { result } = renderArmedGuardHook();
    act(() => result.current.onUserInput());
    vi.useFakeTimers();
    const resolved = vi.fn();

    act(() => {
      void result.current.release().then(resolved);
    });
    await vi.advanceTimersByTimeAsync(5);

    expect(resolved).toHaveBeenCalled();
    expect(window.location.pathname).toBe("/en/game");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("release resolves at once without going back when no entry was pushed", async () => {
    const { result } = renderArmedGuardHook();
    const back = vi.spyOn(window.history, "back");
    const resolved = vi.fn();

    await act(async () => {
      await result.current.release().then(resolved);
    });

    expect(resolved).toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
  });

  it("after release, input pushes nothing", () => {
    renderHarness(true);
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    const length = window.history.length;

    fireEvent.input(nameInput());

    expect(window.history.length).toBe(length);
  });

  it("Discard after a link with an entry pushed goes back, waits for the pop, then pushes", async () => {
    const order: string[] = [];
    const nativeBack = window.history.back.bind(window.history);
    vi.spyOn(window.history, "back").mockImplementation(() => {
      order.push("back");
      nativeBack();
    });
    function onPop() {
      order.push("popstate");
    }
    window.addEventListener("popstate", onPop);
    push.mockImplementation(() => {
      order.push("push");
    });

    try {
      renderHarness(true);
      fireEvent.input(nameInput());
      clickLink("Games");
      await findDialog();
      fireEvent.click(screen.getByRole("button", { name: "Discard" }));

      await waitFor(() => expect(order).toEqual(["back", "popstate", "push"]));
    } finally {
      window.removeEventListener("popstate", onPop);
    }
  });
});

describe("Next rewrites the marked entry", () => {
  it("the next input re-marks the entry without a second push, and release still pops once", async () => {
    renderHarness(true);
    fireEvent.input(nameInput(), { target: { value: "a" } });
    const length = window.history.length;
    stripMark();

    fireEvent.input(nameInput(), { target: { value: "ab" } });

    expect(window.history.length).toBe(length);
    expect(window.history.state).toEqual({ __NA: true, tree: "rewritten", __pgGuard: expect.any(String) });
    const back = vi.spyOn(window.history, "back");
    const pop = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    expect(back).toHaveBeenCalledTimes(1);
    await pop;
    await nextMacrotask();

    expect(back).toHaveBeenCalledTimes(1);
    expect(window.history.state).toEqual({ __NA: true, tree: "game" });
  });

  it("with the mark stripped and no input since, release still pops once", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    stripMark();
    const back = vi.spyOn(window.history, "back");

    const pop = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Release" }));
    expect(back).toHaveBeenCalledTimes(1);
    await pop;
    await nextMacrotask();

    expect(back).toHaveBeenCalledTimes(1);
    expect(window.history.state).toEqual({ __NA: true, tree: "game" });
  });

  it("with the mark stripped, Back while armed still asks", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    stripMark();

    await browserBack();

    await findDialog();
  });

  it("Forward onto a stripped entry closes the Back dialog and does not bounce", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    stripMark();
    await browserBack();
    await findDialog();
    const back = vi.spyOn(window.history, "back");

    await browserForward();
    await nextMacrotask();
    await nextMacrotask();

    expect(back).not.toHaveBeenCalled();
    await expectDialogGone();
    await browserBack();
    await findDialog();
  });

  it("after the skip link, Discard from Back walks past same-path entries to the page before", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    await untilPopstate(() => screen.getByRole("link", { name: "Skip" }).click());
    expect(window.location.hash).toBe("#main-content");
    const length = window.history.length;

    fireEvent.input(nameInput());

    expect(window.history.length).toBe(length + 1);
    await browserBack();
    await findDialog();
    const back = vi.spyOn(window.history, "back");
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() => expect(window.location.pathname).toBe("/en/before"));
    await waitForAnyFurtherBack();
    expect(window.location.pathname).toBe("/en/before");
    expect(back).toHaveBeenCalledTimes(3);
  });
});

describe("traversals with the dialog open, reload prompt, release and scroll", () => {
  it("Forward onto the marked entry closes the Back dialog and does not bounce", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    await browserBack();
    await findDialog();
    const back = vi.spyOn(window.history, "back");

    await browserForward();
    await nextMacrotask();
    await nextMacrotask();

    expect(back).not.toHaveBeenCalled();
    await expectDialogGone();
    await browserBack();
    await findDialog();
  });

  it("remounted dirty on the own entry, Forward, then Back asks", async () => {
    const first = renderHarness(false);
    fireEvent.click(nameInput());
    first.unmount();
    await browserBack();
    renderHarness(true);
    const back = vi.spyOn(window.history, "back");

    await browserForward();
    await nextMacrotask();
    await nextMacrotask();

    expect(back).not.toHaveBeenCalled();
    await browserBack();
    await findDialog();
  });

  it("release with the Back dialog open does not go back", async () => {
    renderHarness(true);
    fireEvent.input(nameInput());
    await browserBack();
    await findDialog();
    const back = vi.spyOn(window.history, "back");

    fireEvent.click(screen.getByRole("button", { name: "Release", hidden: true }));
    await waitForAnyFurtherBack();

    expect(back).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/en/game");
  });

  it("Discard from Back stops at ten back() calls in all, its own and nine walk steps, while same-path entries go on", async () => {
    for (let i = 0; i < 11; i += 1) window.history.pushState({ __NA: true, tree: "game" }, "", "/en/game");
    renderHarness(true);
    fireEvent.input(nameInput());
    await browserBack();
    await findDialog();
    const back = vi.spyOn(window.history, "back");

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(back).toHaveBeenCalledTimes(10));
    await waitForAnyFurtherBack();

    expect(back).toHaveBeenCalledTimes(10);
    expect(window.location.pathname).toBe("/en/game");
  });

  it("Discard's walk stops at the form's path with another search", async () => {
    window.history.pushState({ __NA: true }, "", "/en/game?step=1");
    window.history.pushState({ __NA: true, tree: "game" }, "", "/en/game");
    renderHarness(true);
    fireEvent.input(nameInput());
    await browserBack();
    await findDialog();
    const back = vi.spyOn(window.history, "back");

    const landed = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await landed;
    await waitForAnyFurtherBack();

    expect(window.location.pathname).toBe("/en/game");
    expect(window.location.search).toBe("?step=1");
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("after Discard's walk ends, a Forward back onto the form is not taken as a walk step", async () => {
    renderHarness(true);
    fireEvent.input(nameInput());
    await browserBack();
    await findDialog();
    const landed = nextPopstate();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await landed;
    expect(window.location.pathname).toBe("/en/before");
    const back = vi.spyOn(window.history, "back");

    await browserForward();
    await waitForAnyFurtherBack();

    expect(back).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/en/game");
  });

  it("Back while a link dialog is open keeps the first return-focus target", async () => {
    renderHarness(true);
    fireEvent.click(nameInput());
    const navigate = screen.getByRole("button", { name: "Navigate" });
    navigate.focus();
    fireEvent.click(navigate);
    await findDialog();
    const keepEditing = screen.getByRole("button", { name: "Keep Editing" });
    await waitFor(() => expect(keepEditing).toHaveFocus());

    await browserBack();
    fireEvent.click(keepEditing);

    await waitFor(() => expect(navigate).toHaveFocus());
  });

  it("release takes the reload prompt away at once, before React re-renders", () => {
    const { result } = renderArmedGuardHook();
    let armed = true;

    act(() => {
      void result.current.release();
      armed = isArmed();
    });

    expect(armed).toBe(false);
  });

  it("a second release while the first is in flight returns the same promise and goes back once", async () => {
    const { result } = renderArmedGuardHook();
    act(() => result.current.onUserInput());
    const back = vi.spyOn(window.history, "back");
    const pop = nextPopstate();
    let first = Promise.resolve();
    let second = Promise.resolve();

    act(() => {
      first = result.current.release();
      second = result.current.release();
    });
    await pop;
    await nextMacrotask();
    await nextMacrotask();

    expect(second).toBe(first);
    expect(back).toHaveBeenCalledTimes(1);
    await act(async () => {
      await first;
      await result.current.release();
    });
    await nextMacrotask();
    await nextMacrotask();
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe("/en/game");
  });

  it("marks only the form's own entry manual, and leaves auto behind on release", async () => {
    const modes: ScrollRestoration[] = [];
    recordScrollModes(modes);

    try {
      renderHarness(true);
      fireEvent.input(nameInput());
      expect(modes).toEqual(["auto", "manual", "auto"]);

      const pop = nextPopstate();
      fireEvent.click(screen.getByRole("button", { name: "Release" }));
      await pop;

      expect(modes).toEqual(["auto", "manual", "auto", "auto"]);
    } finally {
      removeFakeScrollRestoration();
    }
  });

  it("release leaves the form's own entry auto", async () => {
    const { entryModes, entryKey } = fakeScrollModesPerEntry();

    try {
      const ownEntry = entryKey();
      renderHarness(true);
      fireEvent.input(nameInput());
      expect(entryModes.get(ownEntry)).toBe("manual");

      const pop = nextPopstate();
      fireEvent.click(screen.getByRole("button", { name: "Release" }));
      await pop;

      expect(entryKey()).toBe(ownEntry);
      expect(entryModes.get(ownEntry)).toBe("auto");
    } finally {
      removeFakeScrollRestoration();
    }
  });

  it("mounting on an entry left manual sets it back to auto", () => {
    const modes: ScrollRestoration[] = ["manual"];
    recordScrollModes(modes);

    try {
      renderHarness(false);

      expect(modes.at(-1)).toBe("auto");
    } finally {
      removeFakeScrollRestoration();
    }
  });

  it.each([
    { name: "armed, Back then Discard", dirty: true },
    { name: "clean, Back passes through", dirty: false },
  ])("the guard's own Back leaves the own entry auto ($name)", async ({ dirty }) => {
    const { entryModes, entryKey } = fakeScrollModesPerEntry();

    try {
      const ownEntry = entryKey();
      renderHarness(dirty);
      fireEvent.click(nameInput());
      expect(entryModes.get(ownEntry)).toBe("manual");

      if (dirty) {
        await browserBack();
        await findDialog();
        const pop = nextPopstate();
        fireEvent.click(screen.getByRole("button", { name: "Discard" }));
        await pop;
      } else {
        await browserBackAndOneMorePop();
      }

      expect(window.location.pathname).toBe("/en/before");
      expect(entryModes.get(ownEntry)).toBe("auto");
    } finally {
      removeFakeScrollRestoration();
    }
  });
});
