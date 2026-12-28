import { act, fireEvent, screen } from "@testing-library/react";
import { startTransition } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("@/components/profile/actions", () => ({
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
  cancelFollowRequest: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn(), close: vi.fn() } }));

import { cancelFollowRequest, followUser, unfollowUser } from "@/components/profile/actions";
import { FollowButton } from "@/components/profile/follow-button";
import type { FollowStateFragment } from "@/components/profile/follow-button.generated";
import { toast } from "@/components/ui/toast";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Followed = Awaited<ReturnType<typeof followUser>>;
type Unfollowed = Awaited<ReturnType<typeof unfollowUser>>;

const REFUSED = "That's no longer possible. This page now shows the latest.";

const stranger: FollowStateFragment = {
  id: "1",
  displayName: "Alice",
  viewerFollowsUser: false,
  viewerSentFollowRequest: null,
};
const followedPerson = { ...stranger, viewerFollowsUser: true };
const askedPerson = { ...stranger, viewerSentFollowRequest: { id: "req-1" } };

const followed: Followed = { kind: "worked", data: { __typename: "FollowUserResponse" } };
const requested: Followed = {
  kind: "worked",
  data: { __typename: "FollowRequestSentResponse", followRequest: { id: "req-2" } },
};
const refused = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
} as const;

function unfollowed(wasMutualFollow = false): Unfollowed {
  return { kind: "worked", data: { __typename: "UnfollowUserResponse", wasMutualFollow } };
}

function button() {
  return screen.getByRole("button");
}

async function press() {
  await act(async () => fireEvent.click(button()));
}

async function pressUndo() {
  await act(async () =>
    vi.mocked(toast.add).mock.calls[0][0].actionProps?.onClick?.({} as never),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(followUser).mockResolvedValue(followed);
  vi.mocked(unfollowUser).mockResolvedValue(unfollowed());
  vi.mocked(cancelFollowRequest).mockResolvedValue({
    kind: "worked",
    data: { __typename: "CancelFollowRequestResponse" },
  });
});

const states = {
  Follow: { person: stranger, name: "Follow Alice", pressed: "false" },
  Following: { person: followedPerson, name: "Unfollow Alice", pressed: "true" },
  Requested: { person: askedPerson, name: "Cancel follow request for Alice", pressed: null },
};

function expectState(text: keyof typeof states) {
  expect(button()).toHaveTextContent(new RegExp(`^${text}$`));
  expect(button()).toHaveAccessibleName(states[text].name);
  expect(button().getAttribute("aria-pressed")).toBe(states[text].pressed);
}

describe("FollowButton", () => {
  it.each(["Follow", "Following", "Requested"] as const)("shows %s as the server says", (text) => {
    renderWithMessages(<FollowButton user={states[text].person} />);

    expectState(text);
  });

  it.each([
    {
      press: "Follow",
      outcome: followed,
      shows: "Following",
      says: "Now following Alice",
      now: { viewerFollowsUser: true, viewerSentFollowRequest: null },
    },
    {
      press: "Follow",
      outcome: requested,
      shows: "Requested",
      says: "Follow request sent to Alice",
      now: { viewerFollowsUser: false, viewerSentFollowRequest: { id: "req-2" } },
    },
    {
      press: "Following",
      outcome: unfollowed(),
      shows: "Follow",
      says: "Unfollowed Alice",
      now: { viewerFollowsUser: false, viewerSentFollowRequest: null },
    },
    {
      press: "Requested",
      outcome: undefined,
      shows: "Follow",
      says: "Follow request cancelled",
      now: { viewerFollowsUser: false, viewerSentFollowRequest: null },
    },
  ] as const)(
    "pressing $press shows $shows, says so to a screen reader and tells its parent",
    async ({ press: before, outcome, shows, says, now }) => {
      if (before === "Follow") vi.mocked(followUser).mockResolvedValue(outcome);
      const onFollowChange = vi.fn();
      renderWithMessages(
        <FollowButton user={states[before].person} onFollowChange={onFollowChange} />,
      );

      await press();

      expectState(shows);
      expect(screen.getByRole("status")).toHaveTextContent(says);
      expect(onFollowChange).toHaveBeenCalledExactlyOnceWith(now);
      expect(toast.add).not.toHaveBeenCalled();
    },
  );

  it("still says what came of it when the page took long to read itself again", async () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const pageRead = Promise.withResolvers<void>();
    renderWithMessages(
      <FollowButton
        user={stranger}
        onFollowChange={() => startTransition(() => pageRead.promise)}
      />,
    );

    await press();
    await act(async () => vi.advanceTimersByTime(3000));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await act(async () => pageRead.resolve());
    expect(screen.getByRole("status")).toHaveTextContent("Now following Alice");

    await act(async () => vi.advanceTimersByTime(3000));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("sends each action for the page's person, about the right thing", async () => {
    const { rerender } = renderWithMessages(<FollowButton user={stranger} />);
    await press();
    rerender(<FollowButton user={followedPerson} />);
    await press();
    rerender(<FollowButton user={askedPerson} />);
    await press();

    expect(followUser).toHaveBeenCalledExactlyOnceWith("me", "1");
    expect(unfollowUser).toHaveBeenCalledExactlyOnceWith("me", "1");
    expect(cancelFollowRequest).toHaveBeenCalledExactlyOnceWith("me", "req-1");
  });

  it("shows what a new read says, not what the button changed before", async () => {
    const { rerender } = renderWithMessages(<FollowButton user={stranger} />);
    await press();
    expectState("Following");

    rerender(<FollowButton user={{ ...stranger }} />);
    expectState("Follow");

    rerender(<FollowButton user={askedPerson} />);
    expectState("Requested");
  });

  it("shows what came of a press although a new read arrived before the answer", async () => {
    const answer = Promise.withResolvers<Followed>();
    vi.mocked(followUser).mockReturnValue(answer.promise);
    const { rerender } = renderWithMessages(<FollowButton user={stranger} />);
    await press();

    rerender(<FollowButton user={{ ...stranger }} />);
    await act(async () => answer.resolve(followed));

    expectState("Following");
  });

  it("shows Following after Undo, also when the person was read again in between", async () => {
    vi.mocked(unfollowUser).mockResolvedValue(unfollowed(true));
    const { rerender } = renderWithMessages(<FollowButton user={followedPerson} />);
    await press();

    rerender(<FollowButton user={{ ...stranger }} />);
    await pressUndo();

    expectState("Following");
  });

  it("waits without showing the new state, sends nothing more, and keeps the focus", async () => {
    const answer = Promise.withResolvers<Unfollowed>();
    vi.mocked(unfollowUser).mockReturnValue(answer.promise);
    renderWithMessages(<FollowButton user={followedPerson} />);
    button().focus();

    await press();
    await press();

    expectState("Following");
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(button()).toHaveFocus();
    expect(unfollowUser).toHaveBeenCalledOnce();

    await act(async () => answer.resolve(unfollowed()));

    expectState("Follow");
    expect(button()).not.toHaveAttribute("aria-disabled", "true");
  });

  it.each([
    { text: "Follow", action: followUser },
    { text: "Following", action: unfollowUser },
    { text: "Requested", action: cancelFollowRequest },
  ] as const)(
    "a refusal leaves $text, says the shared sentence and has the list read again",
    async ({ text, action }) => {
      vi.mocked(action).mockResolvedValue(refused);
      const onFollowChange = vi.fn();
      const readAgain = vi.fn();
      renderWithMessages(
        <FollowButton
          user={states[text].person}
          onFollowChange={onFollowChange}
          readAgain={readAgain}
        />,
      );

      await press();

      expectState(text);
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: REFUSED, type: "error" });
      expect(readAgain).toHaveBeenCalledOnce();
      expect(onFollowChange).not.toHaveBeenCalled();
    },
  );

  it("offers Undo after a mutual follow ended, and Undo follows again", async () => {
    vi.mocked(unfollowUser).mockResolvedValue(unfollowed(true));
    vi.mocked(toast.add).mockReturnValue("toast-1");
    renderWithMessages(<FollowButton user={followedPerson} />);

    await press();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        title: "Unfollowed Alice. You can no longer message each other.",
        timeout: 5000,
        actionProps: expect.objectContaining({ children: "Undo" }),
      }),
    );

    await pressUndo();

    expect(toast.close).toHaveBeenCalledExactlyOnceWith("toast-1");
    expect(followUser).toHaveBeenCalledExactlyOnceWith("me", "1");
    expectState("Following");
  });

  it("keeps showing Following when Undo fails after the button already followed again", async () => {
    vi.mocked(unfollowUser).mockResolvedValue(unfollowed(true));
    vi.mocked(followUser)
      .mockResolvedValueOnce(followed)
      .mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(<FollowButton user={followedPerson} />);

    await press();
    await press();
    await pressUndo();

    expect(followUser).toHaveBeenCalledTimes(2);
    expectState("Following");
  });

  it("has min-w-[6rem] class for layout stability", () => {
    renderWithMessages(<FollowButton user={stranger} />);

    expect(button()).toHaveClass("min-w-[6rem]");
  });
});
