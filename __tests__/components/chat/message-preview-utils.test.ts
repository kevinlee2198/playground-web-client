import { describe, it, expect } from "vitest";
import { createTranslator } from "next-intl";
import {
  getMessagePreviewContent,
  getReplyPreviewContent,
} from "@/components/chat/message-preview-utils";
import type {
  ChatUser,
  MediaChatMessageNode,
  MediaChatMessageReplyTo,
} from "@/lib/types/chat";
import type { ImageResource } from "@/lib/types/resource";
import messages from "../../../messages/en.json";

const t = createTranslator({
  locale: "en",
  messages,
  namespace: "chat.message",
});

const user: ChatUser = {
  id: "1",
  firstName: null,
  lastName: null,
  displayName: "User 1",
};

const image: ImageResource = {
  __typename: "ImageResource",
  id: "r1",
  filename: "court.png",
  size: 10,
  mimeType: "image/png",
  downloadUrl: "https://files.test/court.png",
  createdDate: "2026-01-01T00:00:00Z",
  width: null,
  height: null,
  thumbnailUrl: null,
};

function mediaMessage(
  overrides: Partial<MediaChatMessageNode> = {},
): MediaChatMessageNode {
  return {
    __typename: "MediaChatMessage",
    id: "m1",
    createdDate: "2026-01-01T00:00:00Z",
    user,
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    resource: image,
    caption: null,
    ...overrides,
  };
}

function mediaReply(
  overrides: Partial<MediaChatMessageReplyTo> = {},
): MediaChatMessageReplyTo {
  return {
    __typename: "MediaChatMessage",
    id: "m1",
    user,
    deletedDate: null,
    caption: null,
    resource: image,
    ...overrides,
  };
}

describe("getMessagePreviewContent", () => {
  it("names an image attachment that has no caption", () => {
    expect(getMessagePreviewContent(mediaMessage(), t)).toBe(
      "[Image]",
    );
  });

  it("says a deleted media message is deleted, though its file is gone", () => {
    const deleted = mediaMessage({
      deletedDate: "2026-01-02T00:00:00Z",
      resource: null,
    });

    expect(getMessagePreviewContent(deleted, t)).toBe("This message was deleted");
  });

  it("calls a media message a file when its file is gone before it is marked deleted", () => {
    expect(getMessagePreviewContent(mediaMessage({ resource: null }), t)).toBe(
      "[File]",
    );
  });
});

describe("getReplyPreviewContent", () => {
  it("names an image attachment that has no caption", () => {
    expect(getReplyPreviewContent(mediaReply(), t, new Set())).toBe(
      "[Image]",
    );
  });

  it("says a deleted media message is deleted, though its file is gone", () => {
    const deleted = mediaReply({
      deletedDate: "2026-01-02T00:00:00Z",
      resource: null,
    });

    expect(getReplyPreviewContent(deleted, t, new Set())).toBe("This message was deleted");
  });

  it("calls a media message a file when its file is gone before it is marked deleted", () => {
    expect(
      getReplyPreviewContent(mediaReply({ resource: null }), t, new Set()),
    ).toBe("[File]");
  });
});
