import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/lib/utils";
import { getTranslations } from "next-intl/server";
import { EditableBiography } from "./editable-biography";
import { EditableDisplayName } from "./editable-display-name";
import { FollowActions } from "./follow-actions";
import { FollowCounts } from "@/features/people/follow-counts";
import { ProfileAvatar } from "./profile-avatar";
import type { ProfileHeaderFragment } from "./profile-header.generated";

interface ProfileHeaderProps {
  user: ProfileHeaderFragment;
  isAuthenticated: boolean;
}

export async function ProfileHeader({ user, isAuthenticated }: ProfileHeaderProps) {
  const t = await getTranslations("profile");

  const initials = getInitials(user);

  const profilePictureUrl =
    user.profilePicture?.__typename === "ImageResource"
      ? (user.profilePicture.thumbnailUrl ?? user.profilePicture.downloadUrl)
      : user.profilePicture?.downloadUrl;

  return (
    <section className="mb-8">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        {user.canUpdate ? (
          <ProfileAvatar user={user} />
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

        <div className="flex w-full flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
          {user.canUpdate ? (
            <>
              <EditableDisplayName displayName={user.displayName} />
              <p className="text-muted-foreground wrap-anywhere">{`@${user.username}`}</p>
              <EditableBiography biography={user.biography} />
            </>
          ) : (
            <>
              <div>
                <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">
                  {user.displayName}
                </h1>
                <p className="text-muted-foreground wrap-anywhere">{`@${user.username}`}</p>
              </div>
              {user.biography && (
                <p className="leading-7 text-sm wrap-anywhere">{user.biography}</p>
              )}
            </>
          )}

          <div className="flex flex-col gap-4">
            <FollowCounts
              userId={user.id}
              followerCount={user.followerCount}
              followingCount={user.followingCount}
              isOwnProfile={user.canUpdate}
              listsVisible={user.profileVisible}
            />
            {!user.canUpdate && isAuthenticated ? <FollowActions user={user} /> : null}
          </div>
        </div>
      </div>

      {user.canUpdate && (
        <span className="sr-only">{t("editProfile")}</span>
      )}
    </section>
  );
}
