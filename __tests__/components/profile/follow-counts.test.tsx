import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { FollowStateChange } from "@/lib/types/follow";

vi.mock("@/components/profile/follow-list-dialog", () => ({
  FollowListDialog: () => null,
}));

vi.mock("@/components/profile/follow-actions", () => ({
  FollowActions: ({
    onFollowChange,
  }: {
    onFollowChange: (change: FollowStateChange) => void;
  }) => (
    <>
      <button type="button" onClick={() => onFollowChange({ type: "followed" })}>
        stub follow
      </button>
      <button type="button" onClick={() => onFollowChange({ type: "unfollowed" })}>
        stub unfollow
      </button>
    </>
  ),
}));

import { FollowCounts } from "@/components/profile/follow-counts";
import { ProfileInteractiveSection } from "@/components/profile/profile-interactive-section";

function withIntl(children: React.ReactNode) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

function countButtons() {
  return [
    screen.queryByRole("button", { name: /Followers/ }),
    screen.queryByRole("button", { name: /Following/ }),
  ];
}

function section(props: {
  profileVisibility: "PUBLIC" | "PRIVATE";
  viewerFollowsUser: boolean;
}) {
  return withIntl(
    <ProfileInteractiveSection
      userId={7}
      displayName="Ada"
      initialFollowerCount={3}
      initialFollowingCount={5}
      initialViewerFollowsUser={props.viewerFollowsUser}
      initialUserFollowsViewer={false}
      initialViewerSentFollowRequest={null}
      profileVisibility={props.profileVisibility}
      isOwnProfile={false}
    />,
  );
}

describe("FollowCounts", () => {
  it("opens the lists from buttons when they are visible", () => {
    render(
      withIntl(
        <FollowCounts
          userId={7}
          followerCount={3}
          followingCount={5}
          isOwnProfile={false}
          listsVisible
        />,
      ),
    );

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });

  it("names each button with its count and label, apart", () => {
    render(
      withIntl(
        <FollowCounts
          userId={7}
          followerCount={3}
          followingCount={5}
          isOwnProfile={false}
          listsVisible
        />,
      ),
    );

    expect(screen.getByRole("button", { name: "3 Followers" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "5 Following" })).toBeInTheDocument();
  });

  it("shows the counts as plain text when the lists are private", () => {
    render(
      withIntl(
        <FollowCounts
          userId={7}
          followerCount={3}
          followingCount={5}
          isOwnProfile={false}
          listsVisible={false}
        />,
      ),
    );

    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Followers")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Following")).toBeInTheDocument();
  });
});

describe("ProfileInteractiveSection counts", () => {
  it("are buttons on a public account the viewer does not follow", () => {
    render(section({ profileVisibility: "PUBLIC", viewerFollowsUser: false }));

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });

  it("are plain text on a private account until the viewer follows it", () => {
    render(section({ profileVisibility: "PRIVATE", viewerFollowsUser: false }));

    for (const button of countButtons()) expect(button).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "stub follow" }));

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });

  it("turn to plain text when the viewer unfollows a private account", () => {
    render(section({ profileVisibility: "PRIVATE", viewerFollowsUser: true }));

    for (const button of countButtons()) expect(button).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "stub unfollow" }));

    for (const button of countButtons()) expect(button).not.toBeInTheDocument();
    expect(screen.getByText("Followers")).toBeInTheDocument();
  });
});
