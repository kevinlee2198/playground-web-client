import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ProfileVisibility } from "@/graphql/enums.generated";
import { canSeeFullProfile } from "@/lib/types/follow";
import type { Resource } from "@/lib/types/resource";
import { getInitials } from "@/lib/utils";
import { getTranslations } from "next-intl/server";
import { EditableBiography } from "./editable-biography";
import { EditableDisplayName } from "./editable-display-name";
import { FollowCounts } from "./follow-counts";
import { ProfileAvatar } from "./profile-avatar";
import { ProfileInteractiveSection } from "./profile-interactive-section";

interface ProfileHeaderProps {
  user: {
    id: string;
    username: string;
    firstName: string | null;
    lastName: string | null;
    displayName: string;
    biography: string | null;
    profilePicture?: Resource | null;
    profileVisibility: ProfileVisibility;
    followerCount: number;
    followingCount: number;
    viewerFollowsUser: boolean | null;
    userFollowsViewer: boolean | null;
    viewerSentFollowRequest: { id: string } | null;
  };
  isOwnProfile: boolean;
  isAuthenticated: boolean;
}

export async function ProfileHeader({
  user,
  isOwnProfile,
  isAuthenticated,
}: ProfileHeaderProps) {
  const t = await getTranslations("profile");

  const initials = getInitials(user);

  const profilePictureUrl =
    user.profilePicture?.__typename === "ImageResource"
      ? (user.profilePicture.thumbnailUrl ?? user.profilePicture.downloadUrl)
      : user.profilePicture?.downloadUrl;

  return (
    <section className="mb-8">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        {isOwnProfile ? (
          <ProfileAvatar
            user={{
              id: user.id,
              firstName: user.firstName,
              lastName: user.lastName,
              displayName: user.displayName,
              profilePicture: user.profilePicture ?? null,
            }}
          />
        ) : (
          <Avatar className="h-24 w-24 text-2xl sm:h-32 sm:w-32">
            <AvatarImage
              src={profilePictureUrl ?? undefined}
              alt={user.displayName}
            />
            <AvatarFallback className="text-2xl font-medium">
              {initials}
            </AvatarFallback>
          </Avatar>
        )}

        <div className="flex flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
          {isOwnProfile ? (
            <>
              <EditableDisplayName
                initialDisplayName={user.displayName}
              />
              <p className="text-muted-foreground">@{user.username}</p>
              <EditableBiography
                initialBiography={user.biography}
              />
            </>
          ) : (
            <>
              <div>
                <h1 className="text-3xl font-bold tracking-tight">
                  {user.displayName}
                </h1>
                <p className="text-muted-foreground">@{user.username}</p>
              </div>
              {user.biography && (
                <p className="leading-7 text-sm">{user.biography}</p>
              )}
            </>
          )}

          {!isOwnProfile && isAuthenticated ? (
            <ProfileInteractiveSection
              userId={user.id}
              displayName={user.displayName}
              initialFollowerCount={user.followerCount}
              initialFollowingCount={user.followingCount}
              initialViewerFollowsUser={user.viewerFollowsUser ?? false}
              initialUserFollowsViewer={user.userFollowsViewer ?? false}
              initialViewerSentFollowRequest={user.viewerSentFollowRequest ?? null}
              profileVisibility={user.profileVisibility}
              isOwnProfile={false}
            />
          ) : (
            <FollowCounts
              userId={user.id}
              followerCount={user.followerCount}
              followingCount={user.followingCount}
              isOwnProfile={isOwnProfile}
              listsVisible={canSeeFullProfile(user, isOwnProfile)}
            />
          )}
        </div>
      </div>

      {isOwnProfile && (
        <span className="sr-only">{t("editProfile")}</span>
      )}
    </section>
  );
}
