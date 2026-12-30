import { fireEvent, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { expect, it, vi } from "vitest";
import { MessageBubble } from "@/features/chat/message-bubble";
import type { ChatMessage_MediaChatMessage_Fragment } from "@/features/chat/message-list.generated";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/constants";
import messages from "../../../messages/en.json";
import { renderWithMessages } from "../../helpers/render-with-messages";

const photoWithoutFile: ChatMessage_MediaChatMessage_Fragment = {
  __typename: "MediaChatMessage",
  id: "m1",
  createdDate: "2026-07-04T02:00:00Z",
  user: { id: "2", firstName: null, lastName: null, displayName: "Sam" },
  updatedDate: null,
  deletedDate: null,
  replyTo: null,
  resource: null,
  caption: "The new court",
};

function show(
  message: ComponentProps<typeof MessageBubble>["message"],
  props: Partial<ComponentProps<typeof MessageBubble>> = {},
  texts = messages,
) {
  renderWithMessages(
    <MessageBubble
      message={message}
      isOwn={false}
      isGroupStart
      canSendMessage
      canModerateMessages={false}
      isEditing={false}
      isSavingEdit={false}
      deletedMessageIds={new Set()}
      onReply={vi.fn()}
      onEditChange={vi.fn()}
      onSaveEdit={vi.fn()}
      onCancelEdit={vi.fn()}
      onDelete={vi.fn()}
      onReport={vi.fn()}
      onScrollToReply={vi.fn()}
      {...props}
    />,
    texts,
  );
}

const { resource: _resource, caption: _caption, ...photo } = photoWithoutFile;
const text = { ...photo, __typename: "TextChatMessage", content: "Hello" } as const;

function edit(content: string, props: Partial<ComponentProps<typeof MessageBubble>> = {}) {
  const onSaveEdit = vi.fn();
  show(
    text,
    { isOwn: true, isEditing: true, keptEdit: content, onSaveEdit, ...props },
  );
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
  return onSaveEdit;
}

it("says that a photo's file is missing, and keeps its caption", () => {
  show(photoWithoutFile);

  expect(screen.getByText("This file is no longer available.")).toBeInTheDocument();
  expect(screen.getByText("The new court")).toBeInTheDocument();
});

it("describes a photo by who sent it", () => {
  const picture = {
    __typename: "ImageResource",
    downloadUrl: "https://files.example.com/photo.jpg",
    thumbnailUrl: null,
  } as const;

  show({ ...photoWithoutFile, resource: picture });

  expect(screen.getByRole("img", { name: "Photo from Sam" })).toBeInTheDocument();
});

it("takes the words for a browser that cannot play a video from the messages", () => {
  const texts = structuredClone(messages);
  Object.assign(texts.common.errors, { videoNotSupported: "[no video]" });
  const video = {
    __typename: "VideoResource",
    downloadUrl: "https://files.example.com/dunk.mp4",
  } as const;

  show({ ...photoWithoutFile, resource: video }, {}, texts);

  expect(document.querySelector("video")).toHaveTextContent("[no video]");
});

it.each([
  { isOwn: false, canModerateMessages: false, offered: ["Reply", "Report"] },
  { isOwn: false, canModerateMessages: true, offered: ["Reply", "Report", "Delete"] },
  { isOwn: true, canModerateMessages: false, offered: ["Reply", "Delete"] },
])("offers $offered when isOwn is $isOwn and canModerateMessages is $canModerateMessages", ({ offered, ...who }) => {
  show(photoWithoutFile, who);

  fireEvent.click(screen.getByRole("button", { name: "More options" }));

  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(offered);
});

it("offers only what is left where nothing can be sent", () => {
  show(text, { isOwn: true, canSendMessage: false });

  fireEvent.click(screen.getByRole("button", { name: "More options" }));

  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Delete"]);
});

it("still offers to report somebody else's message where nothing can be sent", () => {
  const onReport = vi.fn();
  show(photoWithoutFile, { canSendMessage: false, onReport });

  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Report"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "Report" }));

  expect(onReport).toHaveBeenCalledOnce();
});

it("says only that a photo was deleted when it was", () => {
  show({ ...photoWithoutFile, deletedDate: "2026-07-05T02:00:00Z" });

  expect(screen.getByText("This message was deleted")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "More options" })).not.toBeInTheDocument();
  expect(screen.queryByText("This file is no longer available.")).not.toBeInTheDocument();
});

it("does not save an edit that is longer than the server takes, and says so", () => {
  const onSaveEdit = edit("x".repeat(CHAT_MESSAGE_MAX_LENGTH + 1));

  expect(onSaveEdit).not.toHaveBeenCalled();
  const box = screen.getByRole("textbox");
  expect.soft(box).toHaveAccessibleName("Edit message");
  expect.soft(box).toBeInvalid();
  expect.soft(box).toHaveAccessibleDescription("Must be 5,000 characters or less");
  expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
});

it("does not count the spaces around an edit, which are not saved", () => {
  const longest = "x".repeat(CHAT_MESSAGE_MAX_LENGTH);
  const onSaveEdit = edit(`${longest} `);

  expect(onSaveEdit).toHaveBeenCalledExactlyOnceWith(longest);
  expect(screen.queryByText("Must be 5,000 characters or less")).not.toBeInTheDocument();
});

it("keeps the words of an edit to read, but does not save them, where nothing can be sent", () => {
  const onSaveEdit = edit("Hello there", { canSendMessage: false });

  expect(onSaveEdit).not.toHaveBeenCalled();
  expect(screen.getByRole("textbox")).toHaveValue("Hello there");
  expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
});

it("neither saves, closes nor takes more text while an edit is being saved", () => {
  const onCancelEdit = vi.fn();
  const onSaveEdit = edit("Hello there", { isSavingEdit: true, onCancelEdit });
  fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });

  expect(onSaveEdit).not.toHaveBeenCalled();
  expect(onCancelEdit).not.toHaveBeenCalled();
  expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
});
