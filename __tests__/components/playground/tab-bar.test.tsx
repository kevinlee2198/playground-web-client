import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchCurrentUser } = vi.hoisted(() => ({ fetchCurrentUser: vi.fn() }));

vi.mock("@/components/auth/actions", () => ({ fetchCurrentUser }));

vi.mock("@/lib/auth-client", () => ({
  useSession: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => {
    const map: Record<string, string> = {
      "nav.feed": "Feed",
      "nav.games": "Games",
      "nav.messages": "Messages",
      "nav.profile": "Profile",
    };
    return map[key] ?? key;
  },
}));

vi.mock("@/components/playground/scroll-direction-provider", () => ({
  useScrollDirectionContext: () => "idle",
}));

import { TabBar } from "@/components/playground/tab-bar";
import { usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/auth-client";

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
  fetchCurrentUser.mockResolvedValue({ status: "error" });
});

describe("TabBar", () => {
  it("keeps all four tabs when the username gets no answer", async () => {
    const onUnhandled = vi.fn();
    process.on("unhandledRejection", onUnhandled);
    fetchCurrentUser.mockRejectedValue(new TypeError("Failed to fetch"));
    setupAuthenticated("/games");

    render(<TabBar signedInOnServer />);
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    process.off("unhandledRejection", onUnhandled);

    expect(fetchCurrentUser).toHaveBeenCalledOnce();
    expect(onUnhandled).not.toHaveBeenCalled();
    expect(screen.getAllByRole("link")).toHaveLength(4);
  });

  it("renders null when the session turns out to be signed out", () => {
    setupUnauthenticated();

    const { container } = render(<TabBar signedInOnServer />);
    expect(container.firstChild).toBeNull();
  });

  it("renders null while session is pending for a signed-out visitor", () => {
    setupUnauthenticated({ isPending: true });

    const { container } = render(<TabBar signedInOnServer={false} />);
    expect(container.firstChild).toBeNull();
  });

  it("is already there while session is pending for a signed-in user", () => {
    setupUnauthenticated({ isPending: true });

    render(<TabBar signedInOnServer />);
    expect(
      screen.getByRole("navigation", { name: /main/i }),
    ).toBeInTheDocument();
  });

  it("stays hidden when a signed-out session is fetched again", () => {
    setupUnauthenticated();
    const { container, rerender } = render(<TabBar signedInOnServer />);

    setupUnauthenticated({ isPending: true });
    rerender(<TabBar signedInOnServer />);
    expect(container.firstChild).toBeNull();
  });

  it("appears when the user signed in after the server rendered", () => {
    setupAuthenticated();

    render(<TabBar signedInOnServer={false} />);
    expect(
      screen.getByRole("navigation", { name: /main/i }),
    ).toBeInTheDocument();
  });

  it("renders all four tabs when authenticated", () => {
    setupAuthenticated();

    render(<TabBar signedInOnServer />);

    expect(screen.getByText("Feed")).toBeInTheDocument();
    expect(screen.getByText("Games")).toBeInTheDocument();
    expect(screen.getByText("Messages")).toBeInTheDocument();
    expect(screen.getByText("Profile")).toBeInTheDocument();
  });

  it("marks Feed tab as active on root path", () => {
    setupAuthenticated("/");

    render(<TabBar signedInOnServer />);

    const feedLink = screen.getByText("Feed").closest("a");
    expect(feedLink).toHaveAttribute("aria-current", "page");
  });

  it("does not mark Profile as current before the username is known", () => {
    setupAuthenticated("/");

    render(<TabBar signedInOnServer />);

    const profileLink = screen.getByText("Profile").closest("a");
    expect(profileLink).not.toHaveAttribute("aria-current");
  });

  it("marks Games tab as active on /games path", () => {
    setupAuthenticated("/games");

    render(<TabBar signedInOnServer />);

    const gamesLink = screen.getByText("Games").closest("a");
    expect(gamesLink).toHaveAttribute("aria-current", "page");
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

      render(<TabBar signedInOnServer />);
      fireEvent.click(screen.getByRole("link", { name: "Games" }));

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    });

    it("jumps to the top without motion when the user asks for reduced motion", () => {
      setupAuthenticated("/games");
      emulateReducedMotion(true);
      const scrollTo = vi.fn();
      vi.stubGlobal("scrollTo", scrollTo);

      render(<TabBar signedInOnServer />);
      fireEvent.click(screen.getByRole("link", { name: "Games" }));

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
    });
  });

  it("has navigation role and aria-label", () => {
    setupAuthenticated();

    render(<TabBar signedInOnServer />);

    expect(
      screen.getByRole("navigation", { name: /main/i }),
    ).toBeInTheDocument();
  });
});
