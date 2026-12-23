import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FetchUserResult } from "@/components/auth/actions";

const { fetchCurrentUser, signOut, useSession } = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn<() => Promise<FetchUserResult>>(),
  signOut: vi.fn(),
  useSession: vi.fn(),
}));

vi.mock("@/components/auth/actions", () => ({ fetchCurrentUser }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak: vi.fn(), signOut, useSession }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/playground/user-avatar-menu", () => ({
  UserAvatarMenu: ({ user }: { user: { username: string } }) => <p>{user.username}</p>,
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
    data: isSignedIn ? { user: { id: "session-user" } } : null,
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
  signOut.mockImplementation(async () => {
    hasSession(false);
    view.rerender(<AuthButton />);
  });
});

describe("AuthButton", () => {
  it("returning to the tab after a refusal shows Sign In", async () => {
    await open();
    expect(screen.getByText("alice")).toBeInTheDocument();
    fetchCurrentUser.mockResolvedValue({ status: "unauthenticated" });

    await returnToTheTab();

    expect(signOut).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "auth.signIn" })).toBeInTheDocument();
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
  });

  it("returning after an outage shows the person", async () => {
    fetchCurrentUser.mockResolvedValue({ status: "error" });
    await open();
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
    fetchCurrentUser.mockResolvedValue(ALICE);

    await returnToTheTab();

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });
});
