import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUserQuery } from "@/app/api/read/current-user/current-user.generated";
import type { ReadResult } from "@/lib/graphql/read-for";

type Read = ReadResult<CurrentUserQuery["me"]>;

const { readCurrentUser, notify, useSession } = vi.hoisted(() => ({
  readCurrentUser: vi.fn<() => Promise<Read>>(),
  notify: vi.fn(),
  useSession: vi.fn(),
}));

vi.mock("@/app/api/read/current-user/read-current-user", () => ({ readCurrentUser }));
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
import { CurrentUserProvider } from "@/components/auth/current-user";

const ALICE: Read = {
  kind: "loaded",
  data: { username: "alice", firstName: "Alice", lastName: "Smith", email: "alice@example.com" },
};

let view: ReturnType<typeof render>;

function Bar() {
  return (
    <CurrentUserProvider>
      <AuthButton />
    </CurrentUserProvider>
  );
}

function hasSession(isSignedIn: boolean) {
  useSession.mockReturnValue({
    data: isSignedIn ? { session: { id: "session" }, user: { id: "session-user", name: "Alice Smith" } } : null,
    isPending: false,
  });
}

async function open() {
  await act(async () => {
    view = render(<Bar />);
  });
}

async function returnToTheTab() {
  hasSession(true);
  await act(async () => view.rerender(<Bar />));
}

beforeEach(() => {
  vi.clearAllMocks();
  hasSession(true);
  readCurrentUser.mockResolvedValue(ALICE);
});

describe("AuthButton", () => {
  it("returning to the tab after a refusal shows Sign In", async () => {
    await open();
    expect(screen.getByText("alice")).toBeInTheDocument();
    readCurrentUser.mockResolvedValue({ kind: "signIn" });

    await returnToTheTab();

    expect(notify.mock.calls).toEqual([["$sessionSignal"]]);
    hasSession(false);
    await act(async () => view.rerender(<Bar />));
    expect(screen.getByRole("button", { name: "auth.signIn" })).toBeInTheDocument();
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
  });

  it("returning after an outage shows the person", async () => {
    readCurrentUser.mockResolvedValue({ kind: "failed" });
    await open();
    expect(screen.queryByText("alice")).not.toBeInTheDocument();
    readCurrentUser.mockResolvedValue(ALICE);

    await returnToTheTab();

    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });
});
