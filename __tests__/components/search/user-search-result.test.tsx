import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/app/[locale]/user/[username]/actions", () => ({
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
}));
vi.mock("@/components/profile/follow-request-actions", () => ({ cancelFollowRequest: vi.fn() }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { UserSearchResult } from "@/components/search/user-search-result";

it("shows Requested for someone the viewer has already asked to follow", () => {
  renderWithMessages(
    <UserSearchResult
      isAuthenticated
      user={{
        id: "2",
        username: "alice",
        firstName: null,
        lastName: null,
        displayName: "Alice",
        viewerFollowsUser: false,
        userFollowsViewer: false,
        viewerSentFollowRequest: { id: "9" },
      }}
    />,
  );

  expect(screen.getByText("Requested")).toBeInTheDocument();
  expect(screen.queryByText("Follow")).toBeNull();
});
