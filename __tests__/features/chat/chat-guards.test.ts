import type { ChatMessageFragment } from "@/components/chat/message-list.generated";
import { isSystemChatMessage, isUserChatMessage } from "@/lib/types/chat-guards";
import { expect, it } from "vitest";

it("takes a message type it does not know for neither a person's message nor a notice", () => {
  const message = { __typename: "RoomRenamedChatMessage" } as unknown as ChatMessageFragment;

  expect(isUserChatMessage(message)).toBe(false);
  expect(isSystemChatMessage(message)).toBe(false);
});
