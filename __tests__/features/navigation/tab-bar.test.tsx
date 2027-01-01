import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { readCurrentUser } = vi.hoisted(() => ({ readCurrentUser: vi.fn() }));

vi.mock("@/components/auth/reads/read-current-user", () => ({ readCurrentUser }));

vi.mock("@/lib/auth-client", () => ({
  useSession: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    onNavigate,
    ...props
  }: {
    children: ReactNode;
    href: string;
    onNavigate: (event: { preventDefault: () => void }) => void;
    [key: string]: unknown;
  }) => (
    <a href={href} onClick={onNavigate} {...props}>
      {children}
    </a>
  ),
  usePathname: vi.fn(),
}));

vi.mock("@/features/chat/use-unread-chats", () => ({ useUnreadChats: vi.fn() }));

vi.mock("@/features/navigation/scroll-direction-provider", () => ({
  useScrollDirectionContext: () => "idle",
}));

import { CurrentUserProvider } from "@/components/auth/current-user";
import { TabBar } from "@/features/navigation/tab-bar";
import { useUnreadChats } from "@/features/chat/use-unread-chats";
import { usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";
import { WithMessages } from "../../helpers/render-with-messages";

const mockUseSession = vi.mocked(useSession);
const mockUsePathname = vi.mocked(usePathname);

function setupAuthenticated(pathname = "/"): void {
  mockUseSession.mockReturnValue({
    data: { user: { id: "1", name: "Test" } },
    isPending: false,
    error: null,
  } as unknown as ReturnType<typeof useSession>);
  mockUsePathname.mockReturnValue(pathname);
}

function setupUnauthenticated(options: { isPending?: boolean } = {}): void {
  mockUseSession.mockReturnValue({
    data: null,
    isPending: options.isPending ?? false,
    error: null,
  } as unknown as ReturnType<typeof useSession>);
  mockUsePathname.mockReturnValue("/");
}

beforeEach(() => {
  readCurrentUser.mockResolvedValue({ kind: "failed" });
  vi.mocked(useUnreadChats).mockReturnValue(0);
});

function App({ children }: { children: ReactNode }) {
  return (
    <WithMessages>
      <CurrentUserProvider>{children}</CurrentUserProvider>
    </WithMessages>
  );
}

function renderInApp(tabBar: ReactElement) {
  return render(tabBar, { wrapper: App });
}

describe("TabBar", () => {
  it.each([
    { unreadChats: 3, name: "Messages, 3 new", number: "3" },
    { unreadChats: 9, name: "Messages, 9 new", number: "9" },
    { unreadChats: 10, name: "Messages, 9+ new", number: "9+" },
    { unreadChats: 0, name: "Messages", number: "" },
  ])("shows $unreadChats unread chats as '$number', and says it in the link's name", ({
    unreadChats,
    name,
    number,
  }) => {
    vi.mocked(useUnreadChats).mockReturnValue(unreadChats);
    setupAuthenticated();

    renderInApp(<TabBar signedInOnServer />);

    const messages = screen.getByRole("link", { name });
    expect(messages).toHaveAttribute("href", "/chat");
    expect(messages.textContent).toBe(`Messages${number}`);
  });

  it("keeps all four tabs when the username gets no answer", async () => {
    setupAuthenticated("/games");

    await act(async () => renderInApp(<TabBar signedInOnServer />));

    expect(screen.getAllByRole("link").map((tab) => tab.textContent)).toEqual([
      "Feed",
      "Games",
      "Messages",
      "Profile",
    ]);
  });

  it("links Profile to the current user's page", async () => {
    readCurrentUser.mockResolvedValue({ kind: "loaded", data: { username: "alice" } });
    setupAuthenticated("/user/alice");

    await act(async () => renderInApp(<TabBar signedInOnServer />));

    const profileLink = screen.getByRole("link", { name: "Profile" });
    expect(profileLink).toHaveAttribute("href", "/user/alice");
    expect(profileLink).toHaveAttribute("aria-current", "page");
  });

  it("renders null when the session turns out to be signed out", () => {
    setupUnauthenticated();

    const { container } = renderInApp(<TabBar signedInOnServer />);
    expect(container.firstChild).toBeNull();
  });

  it("renders null while session is pending for a signed-out visitor", () => {
    setupUnauthenticated({ isPending: true });

    const { container } = renderInApp(<TabBar signedInOnServer={false} />);
    expect(container.firstChild).toBeNull();
  });

  it("is already there while session is pending for a signed-in user", () => {
    setupUnauthenticated({ isPending: true });

    renderInApp(<TabBar signedInOnServer />);
    expect(
      screen.getByRole("navigation", { name: /main/i }),
    ).toBeInTheDocument();
  });

  it("stays hidden when a signed-out session is fetched again", () => {
    setupUnauthenticated();
    const { container, rerender } = renderInApp(<TabBar signedInOnServer />);

    setupUnauthenticated({ isPending: true });
    rerender(<TabBar signedInOnServer />);
    expect(container.firstChild).toBeNull();
  });

  it("appears when the user signed in after the server rendered", () => {
    setupAuthenticated();

    renderInApp(<TabBar signedInOnServer={false} />);
    expect(
      screen.getByRole("navigation", { name: /main/i }),
    ).toBeInTheDocument();
  });

  it("marks Feed tab as active on root path", () => {
    setupAuthenticated("/");

    renderInApp(<TabBar signedInOnServer />);

    const feedLink = screen.getByText("Feed").closest("a");
    expect(feedLink).toHaveAttribute("aria-current", "page");
  });

  it("does not mark Profile as current before the username is known", () => {
    setupAuthenticated("/");

    renderInApp(<TabBar signedInOnServer />);

    const profileLink = screen.getByText("Profile").closest("a");
    expect(profileLink).not.toHaveAttribute("aria-current");
  });

  it("marks Games tab as active on /games path", () => {
    setupAuthenticated("/games");

    renderInApp(<TabBar signedInOnServer />);

    const gamesLink = screen.getByText("Games").closest("a");
    expect(gamesLink).toHaveAttribute("aria-current", "page");
  });

  it.each([
    ["a league's page", "/league/7"],
    ["a group's page", "/group/7"],
  ])("marks Games on %s, and leads from there to the games", (_what, pathname) => {
    setupAuthenticated(pathname);
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);

    renderInApp(<TabBar signedInOnServer />);

    const gamesLink = screen.getByRole("link", { name: "Games" });
    expect(gamesLink).toHaveAttribute("aria-current", "true");
    expect(fireEvent.click(gamesLink)).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  describe("tapping the tab of the current page", () => {
    function emulateReducedMotion(reduce: boolean): void {
      vi.stubGlobal(
        "matchMedia",
        (query: string) =>
          ({
            matches: reduce && query === "(prefers-reduced-motion: reduce)",
            media: query,
          }) as MediaQueryList,
      );
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("scrolls smoothly to the top", () => {
      setupAuthenticated("/games");
      emulateReducedMotion(false);
      const scrollTo = vi.fn();
      vi.stubGlobal("scrollTo", scrollTo);

      renderInApp(<TabBar signedInOnServer />);
      fireEvent.click(screen.getByRole("link", { name: "Games" }));

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    });

    it("jumps to the top without motion when the user asks for reduced motion", () => {
      setupAuthenticated("/games");
      emulateReducedMotion(true);
      const scrollTo = vi.fn();
      vi.stubGlobal("scrollTo", scrollTo);

      renderInApp(<TabBar signedInOnServer />);
      fireEvent.click(screen.getByRole("link", { name: "Games" }));

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    });
  });

  it("has navigation role and aria-label", () => {
    setupAuthenticated();

    renderInApp(<TabBar signedInOnServer />);

    expect(
      screen.getByRole("navigation", { name: /main/i }),
    ).toBeInTheDocument();
  });
});
