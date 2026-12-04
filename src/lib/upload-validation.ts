export type UploadContext = "profilePicture" | "gameMedia" | "chatMedia";

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

/** MIME types allowed for profile pictures (no GIF, matching the server policy) */
export const PROFILE_PICTURE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
] as const;

export const MEDIA_MIME_TYPES = [
  ...IMAGE_MIME_TYPES,
  ...VIDEO_MIME_TYPES,
] as const;

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
export const MAX_VIDEO_SIZE = 100 * 1024 * 1024;
export const MAX_PROFILE_PICTURE_SIZE = 5 * 1024 * 1024;

export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];
export type VideoMimeType = (typeof VIDEO_MIME_TYPES)[number];
export type MediaMimeType = (typeof MEDIA_MIME_TYPES)[number];

export interface FileValidationResult {
  valid: boolean;
  error?: "invalidType" | "fileTooLarge";
}

export function getAcceptAttribute(context: UploadContext): string {
  if (context === "profilePicture") {
    return PROFILE_PICTURE_MIME_TYPES.join(",");
  }
  return MEDIA_MIME_TYPES.join(",");
}

export function isImageMimeType(mimeType: string): mimeType is ImageMimeType {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function isVideoMimeType(mimeType: string): mimeType is VideoMimeType {
  return (VIDEO_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function validateFile(
  file: File,
  context: UploadContext,
): FileValidationResult {
  const allowedTypes =
    context === "profilePicture"
      ? PROFILE_PICTURE_MIME_TYPES
      : MEDIA_MIME_TYPES;

  if (!(allowedTypes as readonly string[]).includes(file.type)) {
    return { valid: false, error: "invalidType" };
  }

  let maxSize = MAX_IMAGE_SIZE;
  if (context === "profilePicture") {
    maxSize = MAX_PROFILE_PICTURE_SIZE;
  } else if (isVideoMimeType(file.type)) {
    maxSize = MAX_VIDEO_SIZE;
  }
  if (file.size > maxSize) {
    return { valid: false, error: "fileTooLarge" };
  }

  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function getMaxSizeLabel(mimeType: string): string {
  return isVideoMimeType(mimeType) ? "100 MB" : "10 MB";
}
