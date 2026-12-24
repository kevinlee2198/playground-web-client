export const profilePictureThumbnailFragment = {
  __typename: true,
  __on: [{ __typeName: "ImageResource", thumbnailUrl: true }],
};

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

export const gameMediaFragment = {
  __typename: true,
  id: true,
  source: true,
  url: true,
  thumbnailUrl: true,
  title: true,
  addedBy: { id: true },
  __on: [{ __typeName: "VideoMedia", embedUrl: true }],
};

export const chatUserFragment = {
  id: true,
  firstName: true,
  lastName: true,
  displayName: true,
};

const userChatMessageFields = {
  user: chatUserFragment,
  updatedDate: true,
  deletedDate: true,
  replyTo: {
    __typename: true,
    id: true,
    deletedDate: true,
    user: chatUserFragment,
    __on: [
      { __typeName: "TextChatMessage", content: true },
      {
        __typeName: "MediaChatMessage",
        caption: true,
        resource: resourceFragment,
      },
    ],
  },
};

export const chatMessageInlineFragments = [
  {
    __typeName: "TextChatMessage",
    ...userChatMessageFields,
    content: true,
  },
  {
    __typeName: "MediaChatMessage",
    ...userChatMessageFields,
    caption: true,
    resource: resourceFragment,
  },
  {
    __typeName: "MemberJoinedChatMessage",
    member: chatUserFragment,
  },
  {
    __typeName: "MemberLeftChatMessage",
    member: chatUserFragment,
  },
];

export const chatMessageNodeSelection = {
  __typename: true,
  id: true,
  createdDate: true,
  __on: chatMessageInlineFragments,
};

export const chatRoomInlineFragments = [
  {
    __typeName: "GroupChatRoom",
    name: true,
  },
];

const notificationUserRefFragment = {
  id: true,
  username: true,
  displayName: true,
};

export const notificationInlineFragments = [
  {
    __typeName: "NewFollowerNotification",
    follower: notificationUserRefFragment,
  },
  {
    __typeName: "GameStartedNotification",
    game: {
      id: true,
      sportType: true,
    },
  },
  {
    __typeName: "AddedToGameNotification",
    game: {
      id: true,
      sportType: true,
      startDate: true,
      startDay: true,
    },
    addedBy: notificationUserRefFragment,
  },
  {
    __typeName: "GameInvitationReceivedNotification",
    inviter: notificationUserRefFragment,
    game: {
      id: true,
      sportType: true,
    },
    invitation: {
      id: true,
    },
  },
  {
    __typeName: "FollowRequestReceivedNotification",
    requester: notificationUserRefFragment,
    followRequest: { id: true },
  },
  {
    __typeName: "FollowRequestApprovedNotification",
    approver: notificationUserRefFragment,
  },
];

export const followUserStateFragment = {
  id: true,
  viewerFollowsUser: true,
  userFollowsViewer: true,
  viewerSentFollowRequest: { id: true },
  followerCount: true,
  followingCount: true,
};

export const followUserRefFragment = {
  id: true,
  username: true,
  displayName: true,
  profilePicture: profilePictureThumbnailFragment,
  viewerFollowsUser: true,
  userFollowsViewer: true,
  viewerSentFollowRequest: { id: true },
};

export const forwardPageInfoFragment = {
  hasNextPage: true,
  endCursor: true,
};

/**
 * Catch-all fragment for the Error interface in union result types.
 * Every error type implements this interface, so this matches all errors.
 * The __typename at the union level still gives the specific error type.
 * Use as: __on: [{ __typeName: "SuccessResponse", ...fields }, errorFragment]
 */
export const errorFragment = { __typeName: "Error", message: true };

/**
 * Selects which AuthorizationError implementer was returned.
 * Spread ONLY into unions that contain an AuthorizationError implementer.
 */
export const authorizationErrorFragment = {
  __typeName: "AuthorizationError",
  authorizationErrorType: { __aliasFor: "__typename" },
};

/**
 * Selects the offending field and machine-readable code of an InvalidInputError.
 * Spread ONLY into unions that contain InvalidInputError.
 */
export const invalidInputErrorFragment = {
  __typeName: "InvalidInputError",
  field: true,
  code: true,
};
