import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/app/[locale]/user/[username]/actions", () => ({ blockUser: vi.fn(), unblockUser: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/profile/follow-button", () => ({ FollowButton: () => null }));
vi.mock("@/components/chat/message-button", () => ({
  MessageButton: ({ whyNot }: { whyNot?: string }) => <p>{whyNot ?? "can write"}</p>,
}));

import { FollowActions } from "@/components/profile/follow-actions";

const EACH_OTHER = "Follow each other to send messages";

it.each([
  { viewerFollowsUser: true, userFollowsViewer: true, said: "can write" },
  { viewerFollowsUser: false, userFollowsViewer: true, said: EACH_OTHER },
  { viewerFollowsUser: false, userFollowsViewer: false, said: EACH_OTHER },
  {
    viewerFollowsUser: true,
    userFollowsViewer: false,
    said: "This person needs to follow you before you can message them",
  },
])(
  "says $said when the viewer follows: $viewerFollowsUser, and is followed: $userFollowsViewer",
  ({ said, ...follows }) => {
    renderWithMessages(<FollowActions userId="ben" displayName="Ben" {...follows} />);

    expect(screen.getByText(said)).toBeInTheDocument();
  },
);
