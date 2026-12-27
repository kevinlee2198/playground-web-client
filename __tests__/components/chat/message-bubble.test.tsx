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

function show(
  message: ChatMessage_MediaChatMessage_Fragment,
  { isOwn = false, canModerateMessages = false } = {},
) {
  renderWithMessages(
    <MessageBubble
      message={message}
      isOwn={isOwn}
      isGroupStart
      canModerateMessages={canModerateMessages}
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

it.each([
  { isOwn: false, canModerateMessages: false, offered: ["Reply"] },
  { isOwn: false, canModerateMessages: true, offered: ["Reply", "Delete"] },
  { isOwn: true, canModerateMessages: false, offered: ["Reply", "Delete"] },
])("offers $offered when isOwn is $isOwn and canModerateMessages is $canModerateMessages", ({ offered, ...who }) => {
  show(photoWithoutFile, who);

  fireEvent.click(screen.getByRole("button", { name: "More options" }));

  expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(offered);
});

it("says only that a photo was deleted when it was", () => {
  show({ ...photoWithoutFile, deletedDate: "2026-07-05T02:00:00Z" });

  expect(screen.getByText("This message was deleted")).toBeInTheDocument();
  expect(screen.queryByText("This file is no longer available.")).not.toBeInTheDocument();
});