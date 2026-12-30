import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }));

vi.mock("@/features/people/actions", () => ({ followUser: vi.fn(), blockUser: vi.fn() }));
vi.mock("@/features/report/actions", () => ({ report: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/features/chat/message-button", () => ({
  MessageButton: ({ whyNot }: { whyNot?: string }) => <p>{whyNot ?? "can write"}</p>,
}));

import { blockUser, followUser } from "@/features/people/actions";
import { FollowActions } from "@/features/profile/follow-actions";
import { report } from "@/features/report/actions";
import { toast } from "@/components/ui/toast";
import { mockProfile } from "../../../tests/fixtures/mock-data/user";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Blocked = Awaited<ReturnType<typeof blockUser>>;

const EACH_OTHER = "Follow each other to send messages";
const NOT_BACK = "This person needs to follow you before you can message them";

const ben = mockProfile({
  id: "ben",
  displayName: "Ben",
  viewerFollowsUser: false,
  userFollowsViewer: false,
});

beforeEach(() => vi.resetAllMocks());

it.each([
  { canSendMessage: true, viewerFollowsUser: true, userFollowsViewer: true, said: "can write" },
  { canSendMessage: true, viewerFollowsUser: false, userFollowsViewer: false, said: "can write" },
  { canSendMessage: false, viewerFollowsUser: true, userFollowsViewer: true, said: NOT_BACK },
  { canSendMessage: false, viewerFollowsUser: true, userFollowsViewer: false, said: NOT_BACK },
  { canSendMessage: false, viewerFollowsUser: false, userFollowsViewer: true, said: EACH_OTHER },
  { canSendMessage: false, viewerFollowsUser: false, userFollowsViewer: false, said: EACH_OTHER },
])(
  "says $said when the server says $canSendMessage, and the viewer follows: $viewerFollowsUser, is followed: $userFollowsViewer",
  ({ said, ...told }) => {
    renderWithMessages(<FollowActions user={{ ...ben, ...told }} />);

    expect(screen.getByText(said)).toBeInTheDocument();
  },
);

it("reads the page again after a follow", async () => {
  vi.mocked(followUser).mockResolvedValue({
    kind: "worked",
    data: { __typename: "FollowUserResponse" },
  });
  renderWithMessages(<FollowActions user={ben} />);

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Follow Ben" })));

  expect(router.refresh).toHaveBeenCalledOnce();
});

it("reports the person, and blocking them afterwards leads to the privacy settings", async () => {
  vi.mocked(report).mockResolvedValue({ kind: "worked", data: { __typename: "ReportResponse" } });
  vi.mocked(blockUser).mockResolvedValue({
    kind: "worked",
    data: { __typename: "BlockUserResponse" },
  });
  renderWithMessages(<FollowActions user={ben} />);
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Report" }));
  await screen.findByRole("dialog", { name: "Report this person" });

  fireEvent.click(screen.getByRole("radio", { name: "An intimate picture" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Block Ben" })));

  expect(report).toHaveBeenCalledExactlyOnceWith(
    "me",
    expect.objectContaining({ subject: { userId: "ben" } }),
  );
  expect(blockUser).toHaveBeenCalledExactlyOnceWith("me", "ben");
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/settings/privacy");
});

describe("blocking", () => {
  const question = () => screen.queryByRole("alertdialog", { name: "Block Ben?" });
  const confirm = () => screen.getByRole("button", { name: "Block User" });

  async function pressBlock() {
    renderWithMessages(<FollowActions user={ben} />);
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Block User" }));
    await screen.findByRole("alertdialog");
    await act(async () => fireEvent.click(confirm()));
  }

  it("cannot be closed or sent twice while it runs, and then the privacy settings take the page's place", async () => {
    const answer = Promise.withResolvers<Blocked>();
    vi.mocked(blockUser).mockReturnValue(answer.promise);

    await pressBlock();
    fireEvent.click(confirm());
    fireEvent.keyDown(confirm(), { key: "Escape" });

    expect(question()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(blockUser).toHaveBeenCalledExactlyOnceWith("me", "ben");
    expect(router.replace).not.toHaveBeenCalled();

    await act(async () =>
      answer.resolve({ kind: "worked", data: { __typename: "BlockUserResponse" } }),
    );

    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/settings/privacy");
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("closes the question after a refusal", async () => {
    vi.mocked(blockUser).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });

    await pressBlock();

    await vi.waitFor(() => expect(question()).not.toBeInTheDocument());
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "That's no longer possible. This page now shows the latest.",
      type: "error",
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("stays open after a failure, ready for another try", async () => {
    vi.mocked(blockUser).mockResolvedValue({ kind: "failed" });

    await pressBlock();

    expect(toast.add).toHaveBeenCalledOnce();
    expect(confirm()).toBeEnabled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
