import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchUserResult } from "@/components/auth/actions";

const { fetchCurrentUser, notify, useSession } = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn<() => Promise<FetchUserResult>>(),
  notify: vi.fn(),
  useSession: vi.fn(),
}));

vi.mock("@/components/auth/actions", () => ({ fetchCurrentUser }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  $store: { notify },
  useSession,
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/playground/user-avatar-menu", () => ({
  UserAvatarMenu: ({ user }: { user: { username?: string; name: string } }) => (
    <p>{user.username ?? user.name}</p>
  ),
}));

import AuthButton from "@/components/auth/auth-button";

const ALICE: FetchUserResult = {
  status: "authenticated",
  user: {
    id: "1",
    username: "alice",
    firstName: "Alice",
    lastName: "Smith",
    displayName: "Alice Smith",
    email: "alice@example.com",
  },
};

let view: ReturnType<typeof render>;

function hasSession(isSignedIn: boolean) {
  useSession.mockReturnValue({
    data: isSignedIn ? { session: { id: "session" }, user: { id: "session-user", name: "Alice Smith" } } : null,
    isPending: false,
  });
}

async function open() {
  await act(async () => {
    view = render(<AuthButton />);
  });
}

async function returnToTheTab() {
  hasSession(true);
  await act(async () => view.rerender(<AuthButton />));
}

beforeEach(() => {
  vi.clearAllMocks();
  hasSession(true);
  fetchCurrentUser.mockResolvedValue(ALICE);
});

describe("AuthButton", () => {
  it("returning to the tab after a refusal shows Sign In", async () => {
    await open();
    expect(screen.getByText("alice")).toBeInTheDocument();
    fetchCurrentUser.mockResolvedValue({ status: "unauthenticated" });

    await returnToTheTab();

    expect(notify.mock.calls).toEqual([["$sessionSignal"]]);
    hasSession(false);
    await act(async () => view.rerender(<AuthButton />));
    expect(screen.getByRole("button", { name: "auth.signIn" })).toBeInTheDocument();
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
  });

  it("a late 'signed out' about the old session ends nothing", async () => {
    await open();
    fetchCurrentUser.mockResolvedValue({ status: "unauthenticated" });

    await returnToTheTab();

    expect(notify.mock.calls).toEqual([["$sessionSignal"]]);
    expect(screen.getByText("alice")).toBeInTheDocument();
  });

  it("a person the backend refuses keeps their menu", async () => {
    fetchCurrentUser.mockResolvedValue({ status: "error" });

    await open();

    expect(screen.getByText("Alice Smith")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "auth.signIn" })).not.toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });

  it("returning after an outage shows the person", async () => {
    fetchCurrentUser.mockResolvedValue({ status: "error" });
    await open();
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
    fetchCurrentUser.mockResolvedValue(ALICE);

    await returnToTheTab();

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });
});
