import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MessageList } from "@/components/chat/message-list";
import type { ChatMessage_TextChatMessage_Fragment } from "@/components/chat/message-list.generated";
import { renderWithMessages } from "../../helpers/render-with-messages";

function mine(id: string, content: string): { node: ChatMessage_TextChatMessage_Fragment } {
  return {
    node: {
      __typename: "TextChatMessage",
      id,
      createdDate: "2026-07-04T02:00:00Z",
      user: { id: "1", firstName: null, lastName: null, displayName: "Me" },
      updatedDate: null,
      deletedDate: null,
      replyTo: null,
      content,
    },
  };
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

it("goes on with an edit that was left, in its own message, and tells what is typed and saved", () => {
  const onEditChange = vi.fn();
  const onSaveEdit = vi.fn();
  renderWithMessages(
    <MessageList
      headingId="conversation"
      messages={[mine("m1", "First"), mine("m2", "Second")]}
      currentUserId="1"
      canModerateMessages={false}
      deletedMessageIds={new Set()}
      onReply={vi.fn()}
      onDelete={vi.fn()}
      onLoadOlder={vi.fn()}
      hasOlderMessages={false}
      isLoadingOlder={false}
      olderFailure={null}
      editingMessageId="m2"
      keptEdit={{ messageId: "m2", content: "Better wo" }}
      onEditChange={onEditChange}
      onSaveEdit={onSaveEdit}
      onCancelEdit={vi.fn()}
    />,
  );
  expect(screen.getByText("First")).toBeInTheDocument();
  expect(screen.queryByText("Second")).not.toBeInTheDocument();
  const field = screen.getByDisplayValue("Better wo");

  fireEvent.change(field, { target: { value: "Better words" } });
  fireEvent.keyDown(field, { key: "Enter" });

  expect(onEditChange).toHaveBeenCalledExactlyOnceWith("m2", "Better words");
  expect(onSaveEdit).toHaveBeenCalledExactlyOnceWith("m2", "Better words");
});
