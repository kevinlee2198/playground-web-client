import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface Here {
  subject: string;
  session: { id: string };
  user: { id: string; name: string; email: string };
}

const { signOutEverywhere, getSession, notify, bar } = vi.hoisted(() => ({
  signOutEverywhere: vi.fn<(shown: string | null) => Promise<boolean>>(),
  getSession: vi.fn<() => Promise<{ data: unknown; error: object | null }>>(),
  notify: vi.fn(),
  bar: { data: null as unknown },
}));

vi.mock("@/app/api/read/current-user/read-current-user", () => ({
  readCurrentUser: async () => ({ kind: "failed" }),
}));
vi.mock("@/components/playground/user-avatar-menu", () => ({
  UserAvatarMenu: ({ onSignOut }: { onSignOut: () => void }) => (
    <button onClick={onSignOut}>Sign Out</button>
  ),
}));
vi.mock("@/lib/sign-out", () => ({ signOutEverywhere }));
vi.mock("@/lib/auth-client", () => ({
  signInWithKeycloak: vi.fn(),
  $store: { notify },
  getSession,
  useSession: () => ({ data: bar.data, isPending: false }),
}));

import AuthButton from "@/components/auth/auth-button";
import { CurrentUserProvider } from "@/components/auth/current-user";
import { Toaster } from "@/components/ui/toast";
import { isLeaving, setLeaving } from "@/lib/who-is-here";
import { renderWithMessages } from "../../helpers/render-with-messages";

const TEN_MINUTES = 10 * 60 * 1000;

const signedIn = (subject: string, session: string): Here => ({
  subject,
  session: { id: session },
  user: { id: subject, name: "Test User", email: "test@example.com" },
});
const A = signedIn("subject", "first");
const A_AGAIN = signedIn("subject", "second");
const B = signedIn("b", "third");

let view: ReturnType<typeof renderWithMessages>;

const messages = () => screen.queryAllByText("Sign-out didn't finish.");
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const page = () => (
  <Toaster>
    <CurrentUserProvider>
      <AuthButton />
    </CurrentUserProvider>
  </Toaster>
);

const isHere = (here: Here | null) => getSession.mockResolvedValue({ data: here, error: null });

async function barShows(here: Here | null) {
  bar.data = here;
  await act(async () => view.rerender(page()));
  await pass(1000);
}

async function press(name: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })));
  await pass(1000);
}

beforeEach(async () => {
  vi.useFakeTimers();
  signOutEverywhere.mockReset();
  signOutEverywhere.mockResolvedValue(false);
  notify.mockReset();
  getSession.mockReset();
  isHere(A);
  bar.data = A;
  await act(async () => {
    view = renderWithMessages(page());
  });
  await press("Sign Out");
  expect(messages()).toHaveLength(1);
});

afterEach(() => {
  act(() => setLeaving(false));
  vi.useRealTimers();
});

it("stays until the person dismisses it", async () => {
  await pass(TEN_MINUTES);
  expect(messages()).toHaveLength(1);

  fireEvent.click(screen.getByLabelText("Close toast"));
  await pass(1000);

  expect(messages()).toHaveLength(0);
});

it("a second failure leaves one message, which stays as well", async () => {
  await press("Try again");
  await pass(TEN_MINUTES);

  expect(signOutEverywhere.mock.calls).toEqual([["subject"], ["subject"]]);
  expect(messages()).toHaveLength(1);
});

it("a failure after a press in the menu leaves one message", async () => {
  await press("Sign Out");

  expect(messages()).toHaveLength(1);
});

it("stays while it is tried again, asks only once, and goes when that succeeds", async () => {
  const answer = Promise.withResolvers<boolean>();
  signOutEverywhere.mockImplementation(() => {
    setLeaving(true);
    return answer.promise;
  });

  await press("Try again");
  await press("Try again");
  expect(messages()).toHaveLength(1);
  expect(signOutEverywhere).toHaveBeenCalledTimes(2);
  await act(async () => answer.resolve(true));
  await pass(1000);

  expect(messages()).toHaveLength(0);
});

describe("the message belongs to the sign-in it was shown for", () => {
  it("the same session is read again: it stays", async () => {
    await barShows({ ...A });

    expect(messages()).toHaveLength(1);
  });

  it("nobody is here: it stays, and the retry goes out", async () => {
    isHere(null);
    await barShows(null);
    expect(messages()).toHaveLength(1);

    await press("Try again");

    expect(signOutEverywhere.mock.calls).toEqual([["subject"], ["subject"]]);
  });

  it.each([
    ["another person's session", B],
    ["the same person, a new session", A_AGAIN],
  ])("%s: it goes", async (_who, here) => {
    await barShows(null);

    await barShows(here);

    expect(messages()).toHaveLength(0);
  });

  it("another session was there before the failure was known: it goes", async () => {
    const answer = Promise.withResolvers<boolean>();
    signOutEverywhere.mockReturnValue(answer.promise);
    await press("Try again");
    await barShows(B);

    await act(async () => answer.resolve(false));
    await pass(1000);

    expect(messages()).toHaveLength(0);
  });

  it.each([
    ["another person", B],
    ["the same person anew", A_AGAIN],
  ])("the bar is behind, %s is here: nothing is sent, it goes, and the bar reads again", async (_who, here) => {
    await barShows(null);
    isHere(here);

    await press("Try again");

    expect(signOutEverywhere).toHaveBeenCalledOnce();
    expect(messages()).toHaveLength(0);
    expect(notify.mock.calls).toEqual([["$sessionSignal"]]);
  });

  describe("while it is asked who is here", () => {
    const status = () => screen.getByText("Signing you out…").closest("[role=status]");

    async function holdTheQuestion() {
      const answer = Promise.withResolvers<{ data: unknown; error: null }>();
      getSession.mockReturnValue(answer.promise);
      await press("Try again");
      return (here: Here | null) => act(async () => answer.resolve({ data: here, error: null }));
    }

    it("the bar says so, and a second press asks nothing", async () => {
      await holdTheQuestion();
      expect(status()).toBeInTheDocument();
      expect(isLeaving()).toBe(true);

      await press("Try again");

      expect(getSession).toHaveBeenCalledOnce();
      expect(signOutEverywhere).toHaveBeenCalledOnce();
    });

    it("another session is here: the bar says nothing any more, and the tab is not leaving", async () => {
      const answers = await holdTheQuestion();

      await answers(B);

      expect(screen.queryByText("Signing you out…")).not.toBeInTheDocument();
      expect(isLeaving()).toBe(false);
      expect(signOutEverywhere).toHaveBeenCalledOnce();
    });

    it("the same session is here: one request goes out", async () => {
      const answers = await holdTheQuestion();

      await answers(A);

      expect(signOutEverywhere.mock.calls).toEqual([["subject"], ["subject"]]);
    });
  });

  it.each([
    ["an error", async () => ({ data: null, error: { status: 500 } })],
    ["a lost connection", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("the question ends in %s: the retry still goes out", async (_what, answer) => {
    getSession.mockImplementation(answer);

    await press("Try again");

    expect(signOutEverywhere).toHaveBeenCalledTimes(2);
  });
});
