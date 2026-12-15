import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { useRef, type ComponentProps, type ReactNode } from "react";
import messages from "../../messages/en.json";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { confirmNavigation } from "@/lib/navigation-guard";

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
        <form ref={formRef}>
          <input aria-label="Name" />
        </form>
        <a href={gamesHref}>Games</a>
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

function withIntl(ui: ReactNode) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      {ui}
    </NextIntlClientProvider>
  );
}

function renderHarness(dirty: boolean) {
  const view = render(withIntl(<Harness dirty={dirty} />));
  function setDirty(next: boolean) {
    view.rerender(withIntl(<Harness dirty={next} />));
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

beforeEach(() => {
  push.mockReset();
  go.mockReset();
  window.history.pushState({ __NA: true }, "", "/en/before");
  window.history.pushState({ __NA: true, tree: "game" }, "", "/en/game");
});

afterEach(() => vi.restoreAllMocks());

describe("links, chrome and reload", () => {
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
    render(withIntl(<LinkHarness {...props} />));

    expect(clickLink("Target", init)).toBe(false);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does not intercept a link click that an earlier listener already prevented", () => {
    render(withIntl(<LinkHarness href="/en/games" />));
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
    await new Promise((resolve) => setTimeout(resolve, 0));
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
