import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import type { ProfileHeaderFragment } from "@/components/profile/profile-header.generated";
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

function section(profileVisible: boolean) {
  return withIntl(
    <ProfileInteractiveSection
      userId="7"
      displayName="Ada"
      initialFollowerCount={3}
      initialFollowingCount={5}
      initialViewerFollowsUser={false}
      initialUserFollowsViewer={false}
      initialViewerSentFollowRequest={null}
      profileVisible={profileVisible}
      isOwnProfile={false}
    />,
  );
}

describe("FollowCounts", () => {
  it("names each button with its count and label, apart", () => {
    render(
      withIntl(
        <FollowCounts
          userId="7"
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
          userId="7"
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
  it("are buttons while the server says the profile is visible, and plain text otherwise", () => {
    const { rerender } = render(section(true));

    for (const button of countButtons()) expect(button).toBeInTheDocument();

    rerender(section(false));

    for (const button of countButtons()) expect(button).not.toBeInTheDocument();
    expect(screen.getByText("Followers")).toBeInTheDocument();
  });

  it("follow what the person just did", () => {
    render(section(true));

    fireEvent.click(screen.getByRole("button", { name: "stub follow" }));
    expect(screen.getByRole("button", { name: "4 Followers" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "stub unfollow" }));
    expect(screen.getByRole("button", { name: "3 Followers" })).toBeInTheDocument();
  });
});

describe("ProfileHeader counts", () => {
  async function header(user: Partial<ProfileHeaderFragment>, isAuthenticated: boolean) {
    return withIntl(
      await ProfileHeader({
        user: {
          id: "7",
          username: "ada",
          firstName: null,
          lastName: null,
          displayName: "Ada",
          biography: null,
          profilePicture: null,
          followerCount: 3,
          followingCount: 5,
          viewerFollowsUser: null,
          userFollowsViewer: null,
          viewerSentFollowRequest: null,
          profileVisible: true,
          canUpdate: false,
          canSendMessage: false,
          ...user,
        },
        isAuthenticated,
      }),
    );
  }

  it("are plain text for a signed-out visitor to a private profile", async () => {
    render(await header({ profileVisible: false }, false));

    for (const button of countButtons()) expect(button).not.toBeInTheDocument();
    expect(screen.getByText("Followers")).toBeInTheDocument();
  });

  it("are buttons for a signed-out visitor to a public profile", async () => {
    render(await header({}, false));

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });

  it("are buttons on your own profile", async () => {
    render(await header({ canUpdate: true }, true));

    for (const button of countButtons()) expect(button).toBeInTheDocument();
  });
});
