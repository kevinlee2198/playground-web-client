import { SystemMessageBubble } from "@/components/chat/system-message-bubble";
import type { SystemChatMessageNode } from "@/lib/types/chat";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

describe("SystemMessageBubble", () => {
  it("says who joined", () => {
    renderWithMessages(
      <SystemMessageBubble
        message={{
          __typename: "MemberJoinedChatMessage",
          id: "1",
          createdDate: "2026-01-01T00:00:00Z",
          member: { id: "7", firstName: null, lastName: null, displayName: "Ada" },
        }}
      />,
    );

    expect(screen.getByText("Ada joined the chat")).toBeInTheDocument();
  });

  it("shows an empty line for a message type it does not know", () => {
    const message = {
      __typename: "RoomRenamedChatMessage",
      id: "1",
      createdDate: "2026-01-01T00:00:00Z",
    } as unknown as SystemChatMessageNode;

    const { container } = renderWithMessages(<SystemMessageBubble message={message} />);

    expect(container.querySelector('[data-slot="marker-content"]')).toBeEmptyDOMElement();
  });
});
