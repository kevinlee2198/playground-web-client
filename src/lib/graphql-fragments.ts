export const resourceFragment = {
  __typename: true,
  id: true,
  filename: true,
  size: true,
  mimeType: true,
  downloadUrl: true,
  createdDate: true,
  __on: [
    {
      __typeName: "ImageResource",
      width: true,
      height: true,
      thumbnailUrl: true,
    },
    {
      __typeName: "FileResource",
    },
  ],
};

export const followUserStateFragment = {
  id: true,
  viewerFollowsUser: true,
  userFollowsViewer: true,
  viewerSentFollowRequest: { id: true },
  followerCount: true,
  followingCount: true,
};

/**
 * Catch-all fragment for the Error interface in union result types.
 * Every error type implements this interface, so this matches all errors.
 * The __typename at the union level still gives the specific error type.
 * Use as: __on: [{ __typeName: "SuccessResponse", ...fields }, errorFragment]
 */
export const errorFragment = { __typeName: "Error", message: true };

/**
 * Selects the offending field and machine-readable code of an InvalidInputError.
 * Spread ONLY into unions that contain InvalidInputError.
 */
export const invalidInputErrorFragment = {
  __typeName: "InvalidInputError",
  field: true,
  code: true,
};
