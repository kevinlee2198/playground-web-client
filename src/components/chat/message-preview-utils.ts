import type { Translator } from "@/i18n/translator";
import type { ChatMessageReplyTo, UserChatMessageNode } from "@/lib/types/chat";

export function getMessagePreviewContent(
  message: UserChatMessageNode,
  t: Translator<"chat.message">,
): string | null {
  if (message.deletedDate) return t("deleted");

  if (message.__typename === "TextChatMessage") {
    return message.content ?? t("deleted");
  }

  if (message.resource?.__typename === "ImageResource") {
    return message.caption ?? t("imageAttachment");
  }
  return message.caption ?? t("fileAttachment");
}

export function getReplyPreviewContent(
  replyTo: ChatMessageReplyTo,
  t: Translator<"chat.message">,
  deletedIds: ReadonlySet<string>,
): string {
  if (replyTo.deletedDate != null || deletedIds.has(replyTo.id)) {
    return t("deleted");
  }
  if (replyTo.__typename === "TextChatMessage") {
    return replyTo.content ?? t("deleted");
  }
  return (
    replyTo.caption ??
    (replyTo.resource?.__typename === "ImageResource"
      ? t("imageAttachment")
      : t("fileAttachment"))
  );
}
