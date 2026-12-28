import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FollowRequestsQuery } from "@/app/api/read/follow-requests/follow-requests.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

type FollowRequests = FollowRequestsQuery["followRequests"];
type Answer = ReadResult<FollowRequests>;

const { readFollowRequests, approve, decline, toast } = vi.hoisted(() => ({
  readFollowRequests: vi.fn<(variables: unknown) => Promise<Answer>>(),
  approve: vi.fn(),
  decline: vi.fn(),
  toast: { add: vi.fn() },
}));

vi.mock("@/app/api/read/follow-requests/read-follow-requests", () => ({ readFollowRequests }));

vi.mock("@/components/profile/actions", () => ({
  approveFollowRequest: approve,
  declineFollowRequest: decline,
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/ui/user-avatar", () => ({
  getInitials: () => "AB",
}));

import { FollowRequestsList } from "@/components/profile/follow-requests-list";

const WORKED = { kind: "worked", data: {} };
const lastPage = { hasNextPage: false, endCursor: null };
const nextPage = { hasNextPage: true, endCursor: "cursor-1" };

function requestsOf(numbers: number[], pageInfo: FollowRequests["pageInfo"] = lastPage): FollowRequests {
  return {
    edges: numbers.map((i) => ({
      node: {
        id: `req-${i}`,
        requester: {
          id: `user-${i}`,
          username: `user${i}`,
          displayName: `User ${i}`,
          profilePicture: null,
        },
      },
    })),
    pageInfo,
  };
}

function listOf(firstPage: FollowRequests) {
  return (
    <>
      <h3 id="follow-requests-heading">Follow Requests</h3>
      <FollowRequestsList firstPage={firstPage} />
    </>
  );
}

async function press(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  await act(async () => fireEvent.click(button));
}

describe("FollowRequestsList", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says so when there are no requests", () => {
    renderWithMessages(listOf(requestsOf([])));

    expect(screen.getByText("No pending follow requests")).toBeInTheDocument();
    expect(readFollowRequests).not.toHaveBeenCalled();
  });

  it("renders follow request items with avatar, display name, and username", () => {
    renderWithMessages(listOf(requestsOf([0, 1])));

    expect(screen.getByText("@user0")).toBeInTheDocument();
    expect(screen.getByText("User 1")).toBeInTheDocument();
    expect(screen.getByText("@user1")).toBeInTheDocument();
    expect(screen.getAllByText("AB")).toHaveLength(2);

    const user0Links = screen.getAllByRole("link").filter((link) =>
      link.getAttribute("href")?.includes("/user/user0"),
    );
    expect(user0Links.length).toBeGreaterThan(0);
  });

  it("links avatar and display name to user profile", () => {
    renderWithMessages(listOf(requestsOf([0])));

    const user0Links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/user/user0");

    expect(user0Links).toHaveLength(2);
  });

  it.each([
    { outcome: { kind: "failed" }, sentence: "Something went wrong. Try again." },
    { outcome: { kind: "signIn" }, sentence: "Sign in, then try again." },
  ] as const)("keeps the request and the focus when the answer is $outcome.kind", async (answer) => {
    decline.mockResolvedValue(answer.outcome);
    renderWithMessages(listOf(requestsOf([0])));

    await press("Decline User 0");

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: answer.sentence, type: "error" });
    expect(screen.getByRole("button", { name: "Decline User 0" })).toHaveFocus();
  });

  it.each([
    ["approving", "Approve User 0", approve],
    ["declining", "Decline User 0", decline],
  ])("shows the new first page after %s, without a message", async (_what, button, decide) => {
    const decision = Promise.withResolvers<typeof WORKED>();
    decide.mockReturnValue(decision.promise);
    const { rerender } = renderWithMessages(listOf(requestsOf([0, 1])));

    await press(button);
    expect(screen.getByRole("button", { name: "Approve User 0" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Decline User 0" })).toHaveAttribute("aria-disabled", "true");
    await act(async () => decision.resolve(WORKED));

    expect(decide).toHaveBeenCalledExactlyOnceWith("me", "req-0");
    expect(toast.add).not.toHaveBeenCalled();
    rerender(listOf(requestsOf([1])));

    expect(screen.queryByText("User 0")).not.toBeInTheDocument();
    expect(screen.getByText("User 1")).toBeInTheDocument();
  });

  it("moves the focus to the same button of the next request, else of the one above, else to the heading", async () => {
    const { rerender } = renderWithMessages(listOf(requestsOf([0, 1, 2])));
    screen.getByRole("button", { name: "Decline User 1" }).focus();

    await act(async () => rerender(listOf(requestsOf([0, 2]))));
    expect(screen.getByRole("button", { name: "Decline User 2" })).toHaveFocus();

    await act(async () => rerender(listOf(requestsOf([0]))));
    expect(screen.getByRole("button", { name: "Decline User 0" })).toHaveFocus();

    await act(async () => rerender(listOf(requestsOf([]))));
    expect(screen.getByRole("heading", { name: "Follow Requests" })).toHaveFocus();
  });

  it("moves the focus past requests that go together, and to the heading when all go", async () => {
    const { rerender } = renderWithMessages(listOf(requestsOf([0, 1, 2, 3, 4])));
    screen.getByRole("button", { name: "Approve User 1" }).focus();

    await act(async () => rerender(listOf(requestsOf([0, 3, 4]))));
    expect(screen.getByRole("button", { name: "Approve User 3" })).toHaveFocus();

    await act(async () => rerender(listOf(requestsOf([]))));
    expect(screen.getByRole("heading", { name: "Follow Requests" })).toHaveFocus();
  });

  it("leaves the focus alone when a request goes that does not have it", async () => {
    const { rerender } = renderWithMessages(listOf(requestsOf([0, 1])));
    const approve = screen.getByRole("button", { name: "Approve User 1" });
    approve.focus();

    await act(async () => rerender(listOf(requestsOf([1]))));

    expect(approve).toHaveFocus();
  });

  it("says it is loading more in a status outside the list's live region, and adds the page", async () => {
    const { intersect } = stubIntersectionObserver();
    const answer = Promise.withResolvers<Answer>();
    readFollowRequests.mockReturnValueOnce(answer.promise);
    renderWithMessages(listOf(requestsOf([0, 1], nextPage)));
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    expect(status.closest("[aria-live]")).toBeNull();
    expect(screen.getByRole("list")).toHaveAttribute("aria-live", "polite");

    await intersect();

    expect(status).toHaveTextContent("Loading…");
    expect(readFollowRequests).toHaveBeenCalledExactlyOnceWith({ after: "cursor-1" });

    await act(async () => answer.resolve({ kind: "loaded", data: requestsOf([2]) }));

    expect(status).toBeEmptyDOMElement();
    expect(status.nextElementSibling).toBeNull();
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(3);
  });

  it("keeps the requests when the next page fails, and the person's place after a retry", async () => {
    const { intersect } = stubIntersectionObserver();
    readFollowRequests
      .mockResolvedValueOnce({ kind: "failed" })
      .mockResolvedValueOnce({ kind: "loaded", data: requestsOf([2]) });
    renderWithMessages(listOf(requestsOf([0, 1], nextPage)));

    await intersect();

    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByText("User 1")).toBeInTheDocument();

    retry.focus();
    await act(async () => fireEvent.click(retry));

    expect(screen.getByText("User 2")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[1]).toHaveFocus();
  });
});
