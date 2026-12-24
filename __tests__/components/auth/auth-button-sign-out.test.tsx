import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchUserResult } from "@/components/auth/actions";

const { fetchCurrentUser, signOutEverywhere, notify, toastAdd, session } = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn<() => Promise<FetchUserResult>>(),
  signOutEverywhere: vi.fn<(shown: string | null) => Promise<boolean>>(),
  notify: vi.fn(),
  toastAdd: vi.fn(),
  session: {
    data: {
      subject: "subject",
      session: { id: "session" },
      user: { id: "session-user", name: "Test User", email: "test@example.com" },
    },
    isPending: false,
  },
}));

vi.mock("@/components/auth/actions", () => ({ fetchCurrentUser }));
vi.mock("@/lib/sign-out", () => ({ signOutEverywhere }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: toastAdd, close: vi.fn() } }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  $store: { notify },
  useSession: () => session,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import AuthButton from "@/components/auth/auth-button";
import { PagePerson } from "@/components/auth/page-person";
import { expectLogout, setLeaving } from "@/lib/who-is-here";
import { renderWithMessages } from "../../helpers/render-with-messages";

const TESS: FetchUserResult = {
  status: "authenticated",
  user: {
    id: "1",
    username: "tess",
    firstName: "Tess",
    lastName: "Unger",
    displayName: "Tess Unger",
    email: "test@example.com",
  },
};

const TESS_SESSION = { id: "session-user", name: "Test User", email: "test@example.com" };

let view: ReturnType<typeof renderWithMessages>;

async function open() {
  await act(async () => {
    view = renderWithMessages(<AuthButton />);
  });
}

async function changeSession(user: typeof session.data.user) {
  session.data = { subject: user.id, session: { id: user.id }, user };
  await act(async () => view.rerender(<AuthButton />));
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
  return screen.findByRole("menuitem", { name: "Sign Out" });
}

beforeEach(() => {
  vi.clearAllMocks();
  session.data = {
    subject: "subject",
    session: { id: "session" },
    user: { id: "session-user", name: "Test User", email: "test@example.com" },
  };
  signOutEverywhere.mockResolvedValue(true);
});

describe("a person the backend refuses, or whose read fails, keeps Sign Out", () => {
  it.each([
    ["the read fails", () => fetchCurrentUser.mockResolvedValue({ status: "error" })],
    ["the app does not answer", () => fetchCurrentUser.mockRejectedValue(new Error("offline"))],
  ])("because %s", async (_why, fail) => {
    fail();
    await open();

    const signOutItem = await openMenu();
    expect(screen.queryByText("View Profile")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();

    await act(async () => fireEvent.click(signOutItem));

    expect(signOutEverywhere.mock.calls).toEqual([["subject"]]);
    expect(toastAdd).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("after a press on Sign Out", () => {
  const KEYCLOAK = "https://keycloak.test/logout?client_id=app";
  const status = () => screen.queryByRole("status");

  afterEach(() => {
    act(() => setLeaving(false));
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function press() {
    fetchCurrentUser.mockResolvedValue(TESS);
    await open();
    const signOutItem = await openMenu();
    await act(async () => fireEvent.click(signOutItem));
  }

  function holdTheAnswer() {
    const answer = Promise.withResolvers<boolean>();
    signOutEverywhere.mockImplementation(() => {
      setLeaving(true);
      return answer.promise;
    });
    return () =>
      act(async () => {
        setLeaving(false);
        answer.resolve(false);
      });
  }

  it("the bar's one status is there before the press and says what is going on, to a screen reader only", async () => {
    const fail = holdTheAnswer();
    fetchCurrentUser.mockResolvedValue(TESS);
    await open();
    const before = status();
    expect(before).toBeEmptyDOMElement();
    const signOutItem = await openMenu();

    await act(async () => fireEvent.click(signOutItem));

    expect(view.container.querySelector("[role=status]")).toBe(before);
    expect(status()).toHaveTextContent("Signing you out…");
    expect(status()).toHaveClass("sr-only");
    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    await fail();
    expect(status()).toBe(before);
    expect(status()).toBeEmptyDOMElement();
  });

  it("a tab that leaves without a press says nothing", async () => {
    fetchCurrentUser.mockResolvedValue(TESS);
    await open();

    act(() => setLeaving(true));

    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    expect(status()).toBeEmptyDOMElement();
  });

  it("a tab that was put back after its Sign Out and leaves again for another reason says nothing", async () => {
    signOutEverywhere.mockImplementation(async () => {
      setLeaving(true);
      return true;
    });
    await press();
    expect(status()).toHaveTextContent("Signing you out…");

    act(() => setLeaving(false));
    act(() => setLeaving(true));

    expect(status()).toBeEmptyDOMElement();
  });

  it("the focus goes back to the account menu when it did not finish, each time", async () => {
    const fail = holdTheAnswer();
    await press();
    act(() => (document.activeElement as HTMLElement).blur());

    await fail();

    const menuButton = () => screen.getByRole("button", { name: "Account menu" });
    expect(menuButton()).toHaveFocus();

    const failAgain = holdTheAnswer();
    const signOutItem = await openMenu();
    await act(async () => fireEvent.click(signOutItem));
    act(() => (document.activeElement as HTMLElement).blur());
    await failAgain();
    expect(menuButton()).toHaveFocus();
  });

  it("the focus stays where the person has put it meanwhile, and is not asked for later", async () => {
    const fail = holdTheAnswer();
    await press();
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();

    await fail();

    expect(field).toHaveFocus();
    field.remove();
    Object.assign(session, { data: null });
    await act(async () => view.rerender(<AuthButton />));
    expect(screen.getByRole("button", { name: "Sign In" })).toBeInTheDocument();
    expect(document.body).toHaveFocus();
  });

  describe("nobody is here any more", () => {
    const signIn = () => screen.getByRole("button", { name: "Sign In" });

    async function becomesNobody() {
      Object.assign(session, { data: null });
      await act(async () => view.rerender(<AuthButton />));
    }

    async function failAfterAPress() {
      const fail = holdTheAnswer();
      await press();
      act(() => (document.activeElement as HTMLElement).blur());
      await fail();
      expect(screen.getByRole("button", { name: "Account menu" })).toHaveFocus();
    }

    it("the focus goes on to Sign In when the menu gives way to it, once", async () => {
      await failAfterAPress();

      await becomesNobody();

      expect(signIn()).toHaveFocus();
      act(() => signIn().blur());
      session.data = { subject: "subject", session: { id: "session" }, user: { ...TESS_SESSION } };
      await act(async () => view.rerender(<AuthButton />));
      await becomesNobody();
      expect(document.body).toHaveFocus();
    });

    it("the focus goes to Sign In when the menu has already gone", async () => {
      const fail = holdTheAnswer();
      await press();
      act(() => (document.activeElement as HTMLElement).blur());
      await becomesNobody();

      await fail();

      expect(signIn()).toHaveFocus();
    });

    it("a person who has left the menu button is not brought back", async () => {
      await failAfterAPress();
      act(() => screen.getByRole("button", { name: "Account menu" }).blur());

      await becomesNobody();

      expect(document.body).toHaveFocus();
    });
  });

  async function waitForKeycloak(page: React.ReactNode) {
    const goTo = vi.fn();
    vi.stubGlobal("location", {
      set href(address: string) {
        goTo(address);
      },
    });
    signOutEverywhere.mockImplementation(async () => {
      vi.useFakeTimers();
      setLeaving(true);
      expectLogout(KEYCLOAK);
      return true;
    });
    await press();
    await act(async () =>
      view.rerender(
        <>
          <AuthButton />
          {page}
        </>,
      ),
    );
    act(() => (document.activeElement as HTMLElement).blur());
    act(() => vi.advanceTimersByTime(30_000));
    return goTo;
  }

  it("Keycloak does not answer for 30 seconds, on a page of nobody in particular: the bar shows the way on", async () => {
    const goTo = await waitForKeycloak(<p>About</p>);

    expect(status()).toHaveTextContent("Signing you out…");
    expect(status()).not.toHaveClass("sr-only");
    expect(view.container.querySelector('[data-slot="skeleton"]')).not.toBeInTheDocument();
    const button = screen.getByRole("button");
    expect(button).toHaveFocus();
    expect(within(button).getByText("Try again")).toHaveClass("max-[399px]:hidden");
    expect(within(button).getByText("Sign Out")).toHaveClass("min-[400px]:hidden");
    fireEvent.click(button);

    expect(goTo.mock.calls).toEqual([[KEYCLOAK]]);
  });

  it("the button leaves the focus where the person has it", async () => {
    const field = document.body.appendChild(document.createElement("input"));
    signOutEverywhere.mockImplementation(async () => {
      vi.useFakeTimers();
      setLeaving(true);
      expectLogout(KEYCLOAK);
      return true;
    });
    await press();
    field.focus();

    act(() => vi.advanceTimersByTime(30_000));

    expect(screen.getByRole("button")).toBeInTheDocument();
    expect(field).toHaveFocus();
    field.remove();
  });

  it("a link from a person's page to one of nobody in particular: the bar takes over", async () => {
    await waitForKeycloak(<PagePerson subject="subject">the page</PagePerson>);

    await act(async () =>
      view.rerender(
        <>
          <AuthButton />
          <p>About</p>
        </>,
      ),
    );

    expect(within(screen.getByRole("button")).getByText("Try again")).toBeInTheDocument();
    expect(view.container.querySelector('[data-slot="skeleton"]')).not.toBeInTheDocument();
  });

  it("the same on a page that shows it itself: the bar keeps its skeleton", async () => {
    await waitForKeycloak(<PagePerson subject="subject">the page</PagePerson>);

    const [button, ...others] = screen.getAllByRole("button");
    expect(others).toEqual([]);
    expect(screen.getByRole("region", { name: "Signing you out…" })).toContainElement(button);
    expect(status()).toHaveClass("sr-only");
    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
  });
});

describe("while the tab is leaving", () => {
  afterEach(() => {
    act(() => setLeaving(false));
  });

  it.each([
    ["the person", () => {}],
    ["nobody any more", () => Object.assign(session, { data: null })],
  ])("the bar offers no Sign In and no menu, with %s here", async (_who, arrange) => {
    fetchCurrentUser.mockResolvedValue(TESS);
    await open();

    act(() => setLeaving(true));
    arrange();
    await act(async () => view.rerender(<AuthButton />));

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
  });
});

it("shows no menu while the current user is being read", async () => {
  fetchCurrentUser.mockReturnValue(new Promise(() => {}));
  await open();

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("links to the profile when the current user can be read", async () => {
  fetchCurrentUser.mockResolvedValue(TESS);
  await open();
  await openMenu();

  expect(screen.getByRole("link", { name: "View Profile" })).toHaveAttribute("href", "/user/tess");
});

describe("when the session becomes another person's", () => {
  const BOB = { id: "bob-session", name: "Bob Jones", email: "bob@example.com" };

  it("shows the name of the session, not the person before, when the new read fails", async () => {
    fetchCurrentUser.mockResolvedValue(TESS);
    await open();
    expect(screen.getByText("TU")).toBeInTheDocument();
    fetchCurrentUser.mockResolvedValue({ status: "error" });

    await changeSession(BOB);

    expect(screen.getByText("BJ")).toBeInTheDocument();
    expect(screen.queryByText("TU")).not.toBeInTheDocument();
    expect(await openMenu()).toBeInTheDocument();
    expect(screen.queryByText("View Profile")).not.toBeInTheDocument();
  });

  it("shows nobody while the new person is being read", async () => {
    fetchCurrentUser.mockResolvedValue(TESS);
    await open();
    expect(screen.getByText("TU")).toBeInTheDocument();
    fetchCurrentUser.mockReturnValue(new Promise(() => {}));

    await changeSession(BOB);

    expect(screen.queryByText("TU")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
  });

  it("ignores a call about the person before that fails late", async () => {
    const late = Promise.withResolvers<FetchUserResult>();
    fetchCurrentUser.mockReturnValueOnce(late.promise);
    await open();
    fetchCurrentUser.mockResolvedValue(TESS);
    await changeSession(BOB);

    await act(async () => late.reject(new Error("offline")));

    expect(screen.getByText("TU")).toBeInTheDocument();
    expect(await openMenu()).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Profile" })).toHaveAttribute("href", "/user/tess");
  });

  it("ignores an answer about the person before that arrives late", async () => {
    const late = Promise.withResolvers<FetchUserResult>();
    fetchCurrentUser.mockReturnValueOnce(late.promise);
    await open();
    fetchCurrentUser.mockResolvedValue({ status: "error" });
    await changeSession(BOB);

    await act(async () => late.resolve({ status: "unauthenticated" }));

    expect(notify).not.toHaveBeenCalled();
    expect(screen.getByText("BJ")).toBeInTheDocument();
  });
});

it("keeps the person when a later read for the same session fails", async () => {
  fetchCurrentUser.mockResolvedValue(TESS);
  await open();
  fetchCurrentUser.mockResolvedValue({ status: "error" });

  await changeSession({ ...session.data.user });
  await openMenu();

  expect(screen.getByRole("link", { name: "View Profile" })).toHaveAttribute("href", "/user/tess");
});
