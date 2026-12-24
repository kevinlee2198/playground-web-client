import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { CurrentUserQuery } from "@/app/api/read/current-user/current-user.generated";
import type { ReadResult } from "@/lib/graphql/read-for";

type Read = ReadResult<CurrentUserQuery["me"]>;

const { readCurrentUser, recheck, useSession } = vi.hoisted(() => ({
  readCurrentUser: vi.fn<() => Promise<Read>>(),
  recheck: vi.fn(),
  useSession: vi.fn(),
}));

vi.mock("@/app/api/read/current-user/read-current-user", () => ({ readCurrentUser }));
vi.mock("@/lib/who-is-here", () => ({ recheck }));
vi.mock("@/lib/auth-client", () => ({ useSession }));

import { CurrentUserProvider, useCurrentUser } from "@/components/auth/current-user";

const ALICE: Read = {
  kind: "loaded",
  data: { username: "alice", firstName: "Alice", lastName: "Smith", email: "alice@example.com" },
};

let view: ReturnType<typeof render>;

function Shown() {
  const read = useCurrentUser();
  return <p>{read ? (read.user?.username ?? "unknown") : "reading"}</p>;
}

function page() {
  return (
    <CurrentUserProvider>
      <Shown />
      <Shown />
    </CurrentUserProvider>
  );
}

function isHere(id: string) {
  useSession.mockReturnValue({ data: { user: { id } }, isPending: false });
}

async function open() {
  await act(async () => {
    view = render(page());
  });
}

async function readAgainFor(id: string) {
  isHere(id);
  await act(async () => view.rerender(page()));
}

function expectShown(text: string) {
  expect(screen.getAllByText(text)).toHaveLength(2);
}

beforeEach(() => {
  vi.resetAllMocks();
  isHere("alice-session");
  readCurrentUser.mockResolvedValue(ALICE);
});

it("reads once for everybody who shows the current user", async () => {
  await open();

  expectShown("alice");
  expect(readCurrentUser).toHaveBeenCalledOnce();
});

it("checks who is here when the read asks for a sign-in", async () => {
  await open();
  readCurrentUser.mockResolvedValue({ kind: "signIn" });

  await readAgainFor("alice-session");

  expect(recheck).toHaveBeenCalledOnce();
  expectShown("alice");
});

it("does nothing when that answer is about the session before", async () => {
  const late = Promise.withResolvers<Read>();
  readCurrentUser.mockReturnValueOnce(late.promise);
  await open();
  await readAgainFor("bob-session");

  await act(async () => late.resolve({ kind: "signIn" }));

  expect(readCurrentUser).toHaveBeenCalledTimes(2);
  expect(recheck).not.toHaveBeenCalled();
});

it.each<Read>([{ kind: "failed" }, { kind: "notFound" }])(
  "keeps the person when a later read for the same session fails: $kind",
  async (answer) => {
    await open();
    readCurrentUser.mockResolvedValue(answer);

    await readAgainFor("alice-session");

    expect(readCurrentUser).toHaveBeenCalledTimes(2);
    expectShown("alice");
  },
);

it("shows nobody while another person is being read", async () => {
  await open();
  readCurrentUser.mockReturnValue(new Promise(() => {}));

  await readAgainFor("bob-session");

  expectShown("reading");
});

it("ignores a late answer about the person before", async () => {
  const late = Promise.withResolvers<Read>();
  readCurrentUser.mockReturnValueOnce(late.promise);
  await open();
  readCurrentUser.mockResolvedValue({ kind: "failed" });
  await readAgainFor("bob-session");

  await act(async () => late.resolve(ALICE));

  expectShown("unknown");
});
