import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserChatMessage } from "@/lib/types/chat-guards";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { MessageInput } from "@/components/chat/message-input";
import { createUnsentByRoom } from "@/components/chat/unsent";

function textMessage(id: string, content: string): UserChatMessage {
  return {
    __typename: "TextChatMessage",
    id,
    createdDate: "2026-01-01T00:00:00Z",
    updatedDate: null,
    deletedDate: null,
    replyTo: null,
    content,
    user: { id: "2", firstName: null, lastName: null, displayName: "Other Person" },
  };
}

function sendText(text: string) {
  fireEvent.change(screen.getByPlaceholderText("placeholder"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "send" }));
}

function replyingToFirst(onSendText: () => Promise<void>) {
  const unsent = createUnsentByRoom();
  unsent.change("1", { replyTo: textMessage("m1", "First") });
  render(
    <MessageInput roomId="1" unsent={unsent} onSendText={onSendText} onSendMedia={vi.fn()} />,
  );
  return unsent;
}

afterEach(cleanup);

describe("MessageInput reply clearing", () => {
  it("clears the reply after a send that answered the reply shown", async () => {
    const onSendText = vi.fn().mockResolvedValue(undefined);
    replyingToFirst(onSendText);

    await act(async () => sendText("Hi"));

    expect(onSendText).toHaveBeenCalledWith("Hi", "m1");
    expect(screen.queryByText("First")).not.toBeInTheDocument();
  });

  it("keeps a reply chosen while the send was in flight", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const onSendText = vi.fn().mockReturnValue(promise);
    const unsent = replyingToFirst(onSendText);

    act(() => sendText("Hi"));
    act(() => unsent.change("1", { replyTo: textMessage("m2", "Second") }));
    await act(async () => resolve());

    expect(onSendText).toHaveBeenCalledWith("Hi", "m1");
    expect(screen.getByText("Second")).toBeInTheDocument();
  });
});
