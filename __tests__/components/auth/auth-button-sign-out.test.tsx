import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchUserResult } from "@/components/auth/actions";

const { fetchCurrentUser, getKeycloakLogoutUrl, signOut, session } = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn<() => Promise<FetchUserResult>>(),
  getKeycloakLogoutUrl: vi.fn<() => Promise<string>>(),
  signOut: vi.fn(),
  session: {
    data: { user: { id: "session-user", name: "Test User", email: "test@example.com" } },
    isPending: false,
  },
}));

vi.mock("@/components/auth/actions", () => ({ fetchCurrentUser, getKeycloakLogoutUrl }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  signOut,
  useSession: () => session,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import AuthButton from "@/components/auth/auth-button";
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

let view: ReturnType<typeof renderWithMessages>;

async function open() {
  await act(async () => {
    view = renderWithMessages(<AuthButton />);
  });
}

async function changeSession(user: typeof session.data.user) {
  session.data = { user };
  await act(async () => view.rerender(<AuthButton />));
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
  return screen.findByRole("menuitem", { name: "Sign Out" });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = "";
  session.data = { user: { id: "session-user", name: "Test User", email: "test@example.com" } };
  getKeycloakLogoutUrl.mockResolvedValue("#signed-out");
});

describe("Sign Out is there, and works, when the current user cannot be read", () => {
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

    expect(getKeycloakLogoutUrl).toHaveBeenCalledOnce();
    expect(window.location.hash).toBe("#signed-out");
    expect(signOut).not.toHaveBeenCalled();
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

    expect(signOut).not.toHaveBeenCalled();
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
