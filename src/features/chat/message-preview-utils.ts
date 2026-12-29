import type { Translator } from "@/i18n/translator";
import type { UserChatMessage } from "@/features/chat/chat-guards";

export function getAttachmentLabel(
  resource: { __typename: "ImageResource" | "VideoResource" } | null,
  t: Translator<"chat.message">,
): string {
  if (!resource) return t("fileMissing");
  return resource.__typename === "ImageResource" ? t("imageAttachment") : t("videoAttachment");
}

export function getMessagePreviewContent(
  message: UserChatMessage,
  t: Translator<"chat.message">,
): string | null {
  if (message.deletedDate) return t("deleted");

  if (message.__typename === "TextChatMessage") {
    return message.content ?? t("deleted");
  }

  return message.caption ?? getAttachmentLabel(message.resource, t);
}

export function getReplyPreviewContent(
  replyTo: NonNullable<UserChatMessage["replyTo"]>,
  t: Translator<"chat.message">,
  deletedIds: ReadonlySet<string>,
): string {
  if (replyTo.deletedDate != null || deletedIds.has(replyTo.id)) {
    return t("deleted");
  }
  if (replyTo.__typename === "TextChatMessage") {
    return replyTo.content ?? t("deleted");
  }
  return replyTo.caption ?? getAttachmentLabel(replyTo.resource, t);
}
