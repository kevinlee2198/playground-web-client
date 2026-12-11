import {
  gameMediaFragment,
  gameMetadataFragment,
  gameRecordingFields,
  gameViewerCanFragment,
  locationFragment,
  participantDetailNodeFragment,
  userRefFragment,
  viewerInvitationFragment,
} from "@/lib/graphql-fragments";

export const gameQueryFields = {
  id: true,
  description: true,
  startDate: true,
  ...gameRecordingFields,
  origin: true,
  recording: { recordedAt: true, recordedBy: userRefFragment },
  endDate: true,
  sportType: true,
  metadata: gameMetadataFragment,
  gameStatus: true,
  viewerGameRole: true,
  viewerCan: gameViewerCanFragment,
  visibility: true,
  statEntryMode: true,
  viewerInvitation: viewerInvitationFragment,
  location: locationFragment,
  participants: {
    __args: { first: 50 },
    edges: {
      cursor: true,
      node: participantDetailNodeFragment,
    },
    pageInfo: { hasNextPage: true, endCursor: true },
  },
  media: {
    __args: { first: 12 },
    edges: {
      cursor: true,
      node: gameMediaFragment,
    },
    pageInfo: { hasNextPage: true, endCursor: true },
  },
};
