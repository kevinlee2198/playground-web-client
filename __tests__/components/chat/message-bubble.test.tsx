import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MessageBubble } from "@/components/chat/message-bubble";
import type { ChatMessage_MediaChatMessage_Fragment } from "@/components/chat/message-list.generated";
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

function show(message: ChatMessage_MediaChatMessage_Fragment) {
  renderWithMessages(
    <MessageBubble
      message={message}
      isOwn={false}
      isGroupStart
      currentUserRole={null}
      isEditing={false}
      deletedMessageIds={new Set()}
      onReply={vi.fn()}
      onEditChange={vi.fn()}
      onSaveEdit={vi.fn()}
      onCancelEdit={vi.fn()}
      onDelete={vi.fn()}
      onScrollToReply={vi.fn()}
    />,
  );
}

it("says that a photo's file is missing, and keeps its caption", () => {
  show(photoWithoutFile);

  expect(screen.getByText("This file is no longer available.")).toBeInTheDocument();
  expect(screen.getByText("The new court")).toBeInTheDocument();
});

it("says only that a photo was deleted when it was", () => {
  show({ ...photoWithoutFile, deletedDate: "2026-07-05T02:00:00Z" });

  expect(screen.getByText("This message was deleted")).toBeInTheDocument();
  expect(screen.queryByText("This file is no longer available.")).not.toBeInTheDocument();
});

it("goes on with an edit that was left, and tells what is typed", () => {
  const onEditChange = vi.fn();
  renderWithMessages(
    <MessageBubble
      message={{ ...photoWithoutFile, __typename: "TextChatMessage", content: "First words" }}
      isOwn
      isGroupStart
      currentUserRole={null}
      isEditing
      keptEdit="Better wo"
      deletedMessageIds={new Set()}
      onReply={vi.fn()}
      onEditChange={onEditChange}
      onSaveEdit={vi.fn()}
      onCancelEdit={vi.fn()}
      onDelete={vi.fn()}
      onScrollToReply={vi.fn()}
    />,
  );
  const field = screen.getByRole("textbox");
  expect(field).toHaveValue("Better wo");

  fireEvent.change(field, { target: { value: "Better words" } });

  expect(onEditChange).toHaveBeenCalledExactlyOnceWith("Better words");
});
