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

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async (namespace: "profile") =>
      createTranslator({ locale: "en", messages, namespace }),
  };
});

vi.mock("@/components/profile/profile-avatar", () => ({ ProfileAvatar: () => null }));
vi.mock("@/components/profile/editable-display-name", () => ({
  EditableDisplayName: () => null,
}));
vi.mock("@/components/profile/editable-biography", () => ({
  EditableBiography: () => null,
}));

import { FollowCounts } from "@/components/profile/follow-counts";
import { ProfileHeader } from "@/components/profile/profile-header";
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

describe("ProfileHeader counts", () => {
  async function header(props: {
    profileVisibility: "PUBLIC" | "PRIVATE";
    isOwnProfile: boolean;
    isAuthenticated: boolean;
  }) {
    return withIntl(
      await ProfileHeader({
        user: {
          id: 7,
          username: "ada",
          firstName: null,
          lastName: null,
          displayName: "Ada",
          biography: null,
          profilePicture: null,
          profileVisibility: props.profileVisibility,
          followerCount: 3,
          followingCount: 5,
          viewerFollowsUser: null,
          userFollowsViewer: null,
          viewerSentFollowRequest: null,
        },
        isOwnProfile: props.isOwnProfile,
        isAuthenticated: props.isAuthenticated,
      }),
    );
  }

  it("are plain text for a signed-out visitor to a private profile", async () => {
    render(
      await header({ profileVisibility: "PRIVATE", isOwnProfile: false, isAuthenticated: false }),
    );

    for (const button of countButtons()) expect(button).not.toBeInTheDocument();
    expect(screen.getByText("Followers")).toBeInTheDocument();
  });

  it("are buttons for a signed-out visitor to a public profile", async () => {
    render(
      await header({ profileVisibility: "PUBLIC", isOwnProfile: false, isAuthenticated: false }),
    );

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });

  it("are buttons on your own private profile", async () => {
    render(
      await header({ profileVisibility: "PRIVATE", isOwnProfile: true, isAuthenticated: true }),
    );

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });
});
