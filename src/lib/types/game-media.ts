import type {
  MediaSource,
  MediaType,
  UrlResolutionErrorCode,
} from "@/graphql/enums.generated";

interface GameMediaBase {
  id: string;
  source: MediaSource;
  url: string;
  thumbnailUrl: string | null;
  title: string | null;
  addedBy: {
    id: string;
    displayName: string;
    username: string;
  };
  createdAt: string;
  updatedAt: string | null;
}

export interface ImageMediaNode extends GameMediaBase {
  __typename: "ImageMedia";
}

export interface VideoMediaNode extends GameMediaBase {
  __typename: "VideoMedia";
  description: string | null;
  embedUrl: string | null;
  embedWidth: number | null;
  embedHeight: number | null;
}

export interface LivestreamMediaNode extends GameMediaBase {
  __typename: "LivestreamMedia";
  description: string | null;
  embedUrl: string;
  embedWidth: number | null;
  embedHeight: number | null;
}

export interface LinkMediaNode extends GameMediaBase {
  __typename: "LinkMedia";
  description: string | null;
}

export type GameMediaNode =
  | ImageMediaNode
  | VideoMediaNode
  | LivestreamMediaNode
  | LinkMediaNode;

export interface ResolveUrlPreview {
  type: MediaType;
  source: MediaSource;
  resolvedUrl: string;
  title: string | null;
  description: string | null;
  thumbnailUrl: string | null;
  embedUrl: string | null;
  embedWidth: number | null;
  embedHeight: number | null;
}

export interface ResolveUrlActionResult {
  success: boolean;
  data?: ResolveUrlPreview;
  errorType?: string;
  errorCode?: UrlResolutionErrorCode;
  message?: string;
  existingGameMediaId?: string;
  retryAfterSeconds?: number;
}

export interface AddGameMediaLinkActionResult {
  success: boolean;
  gameMedia?: GameMediaNode;
  errorType?: string;
  errorCode?: UrlResolutionErrorCode;
  message?: string;
  existingGameMediaId?: string;
  retryAfterSeconds?: number;
}

export interface DeleteGameMediaActionResult {
  success: boolean;
  errorType?: string;
  message?: string;
}
