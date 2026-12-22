import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserChatMessageNode } from "@/lib/types/chat";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { MessageInput } from "@/components/chat/message-input";

function textMessage(id: string, content: string): UserChatMessageNode {
  return {
    __typename: "TextChatMessage",
    id,
    createdDate: "2026-01-01T00:00:00Z",
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content,
    user: { id: "2", displayName: "Other Person" },
  } as unknown as UserChatMessageNode;
}

function sendText(text: string) {
  fireEvent.change(screen.getByPlaceholderText("placeholder"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "send" }));
}

afterEach(cleanup);

describe("MessageInput reply clearing", () => {
  it("clears the reply after a send that answered the reply shown", async () => {
    const replyTo = textMessage("m1", "First");
    const onSendText = vi.fn().mockResolvedValue(undefined);
    const onClearReply = vi.fn();
    render(
      <MessageInput
        onSendText={onSendText}
        onSendMedia={vi.fn()}
        replyTo={replyTo}
        onClearReply={onClearReply}
      />,
    );

    await act(async () => sendText("Hi"));

    expect(onSendText).toHaveBeenCalledWith("Hi", "m1");
    expect(onClearReply).toHaveBeenCalledTimes(1);
  });

  it("keeps a reply chosen while the send was in flight", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const onSendText = vi.fn().mockReturnValue(promise);
    const onClearReply = vi.fn();
    const props = {
      onSendText,
      onSendMedia: vi.fn(),
      onClearReply,
    };
    const { rerender } = render(
      <MessageInput {...props} replyTo={textMessage("m1", "First")} />,
    );

    act(() => sendText("Hi"));
    rerender(<MessageInput {...props} replyTo={textMessage("m2", "Second")} />);
    await act(async () => resolve());

    expect(onSendText).toHaveBeenCalledWith("Hi", "m1");
    expect(onClearReply).not.toHaveBeenCalled();
  });
});
