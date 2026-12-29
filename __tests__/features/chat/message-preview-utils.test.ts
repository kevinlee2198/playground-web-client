import { describe, it, expect } from "vitest";
import { createTranslator } from "next-intl";
import {
  getMessagePreviewContent,
  getReplyPreviewContent,
} from "@/features/chat/message-preview-utils";
import type { ChatResourceFragment } from "@/features/chat/message-bubble.generated";
import type { ChatMessage_MediaChatMessage_Fragment } from "@/features/chat/message-list.generated";
import messages from "../../../messages/en.json";

type MediaReply = Extract<
  NonNullable<ChatMessage_MediaChatMessage_Fragment["replyTo"]>,
  { __typename: "MediaChatMessage" }
>;

const t = createTranslator({
  locale: "en",
  messages,
  namespace: "chat.message",
});

const user: ChatMessage_MediaChatMessage_Fragment["user"] = {
  id: "1",
  firstName: null,
  lastName: null,
  displayName: "User 1",
};

const image: ChatResourceFragment = {
  __typename: "ImageResource",
  downloadUrl: "https://files.test/court.png",
  thumbnailUrl: null,
};

function mediaMessage(
  overrides: Partial<ChatMessage_MediaChatMessage_Fragment> = {},
): ChatMessage_MediaChatMessage_Fragment {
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
  overrides: Partial<MediaReply> = {},
): MediaReply {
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

  it("says that a file is missing when the message was not deleted", () => {
    expect(getMessagePreviewContent(mediaMessage({ resource: null }), t)).toBe(
      "This file is no longer available.",
    );
  });
});

describe("getReplyPreviewContent", () => {
  it("names an image attachment that has no caption", () => {
    expect(getReplyPreviewContent(mediaReply(), t, new Set())).toBe(
      "[Image]",
    );
  });

  it("names a video attachment that has no caption", () => {
    const video: ChatResourceFragment = {
      __typename: "VideoResource",
      downloadUrl: "https://files.test/dunk.mp4",
    };

    expect(getReplyPreviewContent(mediaReply({ resource: video }), t, new Set())).toBe(
      "[Video]",
    );
  });

  it("says a deleted media message is deleted, though its file is gone", () => {
    const deleted = mediaReply({
      deletedDate: "2026-01-02T00:00:00Z",
      resource: null,
    });

    expect(getReplyPreviewContent(deleted, t, new Set())).toBe("This message was deleted");
  });

  it("says that a file is missing when the message was not deleted", () => {
    expect(
      getReplyPreviewContent(mediaReply({ resource: null }), t, new Set()),
    ).toBe("This file is no longer available.");
  });
});
