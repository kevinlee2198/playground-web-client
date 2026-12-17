export const profilePictureThumbnailFragment = {
  __typename: true,
  __on: [{ __typeName: "ImageResource", thumbnailUrl: true }],
};

export const userRefFragment = {
  __typename: true,
  id: true,
  displayName: true,
  username: true,
  profilePicture: profilePictureThumbnailFragment,
};

export const gameUserFragment = {
  __typename: true,
  __on: [{ __typeName: "User", ...userRefFragment }],
};

export const guestParticipantFragment = {
  __typename: true,
  id: true,
  displayName: true,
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

const embedMediaFields = {
  description: true,
  embedWidth: true,
  embedHeight: true,
};

/**
 * Inline fragments for the GameMedia interface.
 * ImageMedia has no extra fields so it needs no __on entry.
 *
 * VideoMedia.embedUrl is nullable (String) while LivestreamMedia.embedUrl is
 * non-null (String!). graphql-java rejects merging fields with different
 * nullability shapes, so each type aliases embedUrl to a unique response key.
 * Use normalizeGameMedia() to map the aliased keys back to embedUrl.
 */
export const gameMediaFragment = {
  __typename: true,
  id: true,
  source: true,
  url: true,
  thumbnailUrl: true,
  title: true,
  addedBy: {
    id: true,
    displayName: true,
    username: true,
  },
  createdAt: true,
  updatedAt: true,
  __on: [
    {
      __typeName: "VideoMedia",
      ...embedMediaFields,
      videoEmbedUrl: { __aliasFor: "embedUrl" },
    },
    {
      __typeName: "LivestreamMedia",
      ...embedMediaFields,
      livestreamEmbedUrl: { __aliasFor: "embedUrl" },
    },
    { __typeName: "LinkMedia", description: true },
  ],
};

/**
 * Maps aliased embedUrl fields back to the canonical embedUrl key.
 * Call on every raw GameMedia node returned from a query using gameMediaFragment.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeGameMedia(raw: any): any {
  if (raw?.__typename === "VideoMedia") {
    const { videoEmbedUrl, ...rest } = raw;
    return { ...rest, embedUrl: videoEmbedUrl ?? null };
  }
  if (raw?.__typename === "LivestreamMedia") {
    const { livestreamEmbedUrl, ...rest } = raw;
    return { ...rest, embedUrl: livestreamEmbedUrl };
  }
  return raw;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeGameMediaEdges(edges: any[]): any[] {
  return edges.map((edge) => ({
    ...edge,
    node: normalizeGameMedia(edge.node),
  }));
}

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

export const gameRecordingFields = {
  startDay: true,
  scoreRecorded: true,
  shareToken: true,
};

export const gameMetadataFragment = {
  __typename: true,
  __on: [
    {
      __typeName: "BaseballGameMetadata",
      innings: true,
    },
    {
      __typeName: "BasketballGameMetadata",
      basketballFormat: {
        __aliasFor: "format",
      },
      periods: true,
    },
    {
      __typeName: "TennisGameMetadata",
      tennisFormat: {
        __aliasFor: "format",
      },
      tennisBestOf: {
        __aliasFor: "bestOf",
      },
      tiebreakFinalSet: true,
    },
    {
      __typeName: "FootballGameMetadata",
      footballFormat: {
        __aliasFor: "format",
      },
      periods: true,
    },
    {
      __typeName: "PickleballGameMetadata",
      pickleballFormat: {
        __aliasFor: "format",
      },
      pickleballBestOf: {
        __aliasFor: "bestOf",
      },
      pointsPerGame: true,
      winByTwo: true,
      scoringType: true,
    },
    {
      __typeName: "VolleyballGameMetadata",
      volleyballFormat: {
        __aliasFor: "format",
      },
      volleyballBestOf: {
        __aliasFor: "bestOf",
      },
      pointsPerSet: true,
      pointsPerFinalSet: true,
      winByTwo: true,
    },
  ],
};

export const participantMetadataFragment = {
  __typename: true,
  __on: [
    {
      __typeName: "BaseballParticipantMetadata",
      score: true,
    },
    {
      __typeName: "BasketballParticipantMetadata",
      score: true,
    },
    {
      __typeName: "TennisParticipantMetadata",
      setsWon: true,
      sets: { gamesWon: true, tiebreakPoints: true },
    },
    {
      __typeName: "FootballParticipantMetadata",
      score: true,
    },
    {
      __typeName: "PickleballParticipantMetadata",
      gamesWon: true,
      games: { pointsScored: true },
    },
    {
      __typeName: "VolleyballParticipantMetadata",
      setsWon: true,
      sets: { pointsScored: true },
    },
  ],
};

export const participantNodeFragment = {
  __typename: true,
  __on: [
    {
      __typeName: "TeamInstance",
      id: true,
      name: true,
      roster: gameUserFragment,
      guests: guestParticipantFragment,
      metadata: participantMetadataFragment,
    },
    {
      __typeName: "IndividualParticipant",
      id: true,
      participant: {
        __typename: true,
        __on: [
          { __typeName: "User", ...userRefFragment },
          { __typeName: "GuestParticipant", ...guestParticipantFragment },
        ],
      },
      metadata: participantMetadataFragment,
    },
  ],
};

/**
 * Fragment for viewerFollowingUsers on feed game nodes.
 * Server caps `nodes` at 10. There is no `totalCount` — the UI uses the
 * "{names} and others played" copy pattern in place of a count.
 */
export const viewerFollowingUsersFragment = {
  nodes: {
    id: true,
    displayName: true,
    profilePicture: profilePictureThumbnailFragment,
  },
};

export const participantDetailNodeFragment = {
  __typename: true,
  __on: [
    {
      __typeName: "TeamInstance",
      id: true,
      name: true,
      description: true,
      roster: gameUserFragment,
      guests: guestParticipantFragment,
      metadata: participantMetadataFragment,
    },
    {
      __typeName: "IndividualParticipant",
      id: true,
      participant: {
        __typename: true,
        __on: [
          { __typeName: "User", ...userRefFragment },
          { __typeName: "GuestParticipant", ...guestParticipantFragment },
        ],
      },
      metadata: participantMetadataFragment,
    },
  ],
};

export const locationFragment = {
  id: true,
  name: true,
  address: {
    street: true,
    city: true,
    state: true,
    postalCode: true,
    country: true,
  },
  coordinates: {
    latitude: true,
    longitude: true,
  },
};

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
    addedToGame: {
      __aliasFor: "game",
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

export const gameInvitationFragment = {
  id: true,
  inviter: notificationUserRefFragment,
  invitee: { __typename: true, __on: [{ __typeName: "User", ...notificationUserRefFragment }] },
  status: true,
  acceptedDate: true,
  createdDate: true,
};

export const viewerInvitationFragment = {
  id: true,
  status: true,
  inviter: { id: true, displayName: true },
};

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

export const followRequestFragment = {
  id: true,
  requester: {
    id: true,
    username: true,
    displayName: true,
    profilePicture: profilePictureThumbnailFragment,
  },
  createdDate: true,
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

export const gameViewerCanFragment = {
  update: true,
  delete: true,
  start: true,
  end: true,
  cancel: true,
  finalizeResults: true,
  unfinalizeResults: true,
  manageEditors: true,
  invite: true,
  enterStats: true,
  enterOwnStats: true,
  join: true,
  leave: true,
  addParticipants: true,
  addMedia: true,
  moderateMedia: true,
  reportResult: true,
  confirmResult: true,
  disputeResult: true,
  voidResult: true,
  reschedule: true,
  forfeit: true,
};
