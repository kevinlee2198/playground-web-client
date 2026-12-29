import type { LinkPreviewFragment } from "@/features/game-page/media/add-link-dialog.generated";
import type {
  GameMedia_ImageMedia_Fragment,
  GameMedia_LinkMedia_Fragment,
  GameMedia_VideoMedia_Fragment,
} from "@/features/game-page/media/game-media.generated";
import { TEST_BACKEND_USER_ID } from "../test-ids";

export function mockImageMedia(
  overrides?: Partial<GameMedia_ImageMedia_Fragment>,
): GameMedia_ImageMedia_Fragment {
  return {
    __typename: "ImageMedia",
    id: "media-img-1",
    source: "UPLOAD",
    url: "https://s3.example.com/game-media/photo.jpg",
    thumbnailUrl: "https://s3.example.com/game-media/thumb.jpg",
    title: "Game photo",
    addedBy: { id: TEST_BACKEND_USER_ID },
    ...overrides,
  };
}

export function mockVideoMedia(
  overrides?: Partial<GameMedia_VideoMedia_Fragment>,
): GameMedia_VideoMedia_Fragment {
  return {
    __typename: "VideoMedia",
    id: "media-vid-1",
    source: "YOUTUBE",
    url: "https://www.youtube.com/watch?v=abc123",
    thumbnailUrl: "https://img.youtube.com/vi/abc123/0.jpg",
    title: "Game Highlights",
    embedUrl: "https://www.youtube-nocookie.com/embed/abc123",
    addedBy: { id: TEST_BACKEND_USER_ID },
    ...overrides,
  };
}

export function mockLinkMedia(
  overrides?: Partial<GameMedia_LinkMedia_Fragment>,
): GameMedia_LinkMedia_Fragment {
  return {
    __typename: "LinkMedia",
    id: "media-link-1",
    source: "CUSTOM_URL",
    url: "https://example.com/article",
    thumbnailUrl: "https://example.com/og-image.jpg",
    title: "Game Recap Article",
    addedBy: { id: TEST_BACKEND_USER_ID },
    ...overrides,
  };
}

export function mockLinkPreview(
  overrides?: Partial<LinkPreviewFragment>,
): LinkPreviewFragment {
  return {
    type: "VIDEO",
    source: "YOUTUBE",
    resolvedUrl: "https://www.youtube.com/watch?v=abc123",
    title: "Test Video Title",
    description: "Test description",
    thumbnailUrl: "https://img.youtube.com/vi/abc123/0.jpg",
    ...overrides,
  };
}
