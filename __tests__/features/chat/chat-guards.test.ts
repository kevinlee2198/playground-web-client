import type { ChatMessageFragment } from "@/features/chat/message-list.generated";
import { isSystemChatMessage, isUserChatMessage } from "@/features/chat/chat-guards";
import { expect, it } from "vitest";

it("takes a message type it does not know for neither a person's message nor a notice", () => {
  const message = { __typename: "RoomRenamedChatMessage" } as unknown as ChatMessageFragment;

  expect(isUserChatMessage(message)).toBe(false);
  expect(isSystemChatMessage(message)).toBe(false);
});
