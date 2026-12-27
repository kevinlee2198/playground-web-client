export interface MutualFollowUser {
  id: string;
  displayName: string;
  username: string;
  profilePicture: {
    __typename: "ImageResource";
    thumbnailUrl: string | null;
  } | null;
}
