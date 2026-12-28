import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MessageInput, type OutgoingMessage } from "@/components/chat/message-input";
import type { ChatMessage_TextChatMessage_Fragment } from "@/components/chat/message-list.generated";
import { createUnsentByRoom, type Unsent } from "@/components/chat/unsent";
import { CHAT_MESSAGE_MAX_LENGTH } from "@/lib/constants";
import { renderWithMessages } from "../../helpers/render-with-messages";

function textMessage(id: string, content: string): ChatMessage_TextChatMessage_Fragment {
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

const first = textMessage("m1", "First");
const second = textMessage("m2", "Second");

const onSend = vi.fn<(message: OutgoingMessage) => Promise<boolean>>();

function show(held: Partial<Unsent>, { readOnly = false } = {}) {
  const unsent = createUnsentByRoom();
  unsent.change("1", held);
  renderWithMessages(
    <MessageInput roomId="1" unsent={unsent} onSend={onSend} readOnly={readOnly} />,
  );
  return unsent;
}

function pressSend() {
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}

function photo() {
  return new File(["x"], "photo.jpg", { type: "image/jpeg" });
}

beforeEach(() => {
  onSend.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
});

afterEach(cleanup);

describe("MessageInput reply clearing", () => {
  it("clears the reply after a send that answered the reply shown", async () => {
    onSend.mockResolvedValue(true);
    show({ text: "Hi", replyTo: first });

    await act(async () => pressSend());

    expect(onSend).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ text: "Hi", replyToId: "m1" }),
    );
    expect(screen.queryByText("First")).not.toBeInTheDocument();
  });

  it("keeps a reply chosen while the send was in flight", async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    onSend.mockReturnValue(promise);
    const unsent = show({ text: "Hi", replyTo: first });

    act(() => pressSend());
    act(() => unsent.change("1", { replyTo: second }));
    await act(async () => resolve(true));

    expect(onSend).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ replyToId: "m1" }));
    expect(screen.getByText("Second")).toBeInTheDocument();
  });
});

describe("MessageInput sending again", () => {
  async function idsBeforeAndAfter(
    change: (unsent: ReturnType<typeof createUnsentByRoom>) => void,
    firstTryWorks = false,
  ) {
    onSend.mockResolvedValueOnce(firstTryWorks).mockResolvedValueOnce(false);
    const unsent = show({ text: "Hi", file: photo(), replyTo: first });
    await act(async () => pressSend());
    act(() => change(unsent));
    await act(async () => pressSend());
    return onSend.mock.calls.map(([{ requestId }]) => requestId);
  }

  it.each<[string, (unsent: ReturnType<typeof createUnsentByRoom>) => void]>([
    ["nothing changed", () => {}],
    ["only a space was added", (unsent) => unsent.change("1", { text: "Hi " })],
    [
      "somebody edited the message it answers",
      (unsent) =>
        unsent.updateReply("1", { ...first, content: "New", updatedDate: "2026-01-02T00:00:00Z" }),
    ],
  ])("is the same message when %s", async (_what, change) => {
    const [before, after] = await idsBeforeAndAfter(change);

    expect(before).toEqual(expect.any(String));
    expect(after).toBe(before);
  });

  it.each<[string, Partial<Unsent>]>([
    ["text", { text: "Hello" }],
    ["file", { file: photo() }],
    ["reply", { replyTo: second }],
  ])("is another message with another %s", async (_what, changed) => {
    const [before, after] = await idsBeforeAndAfter((unsent) => unsent.change("1", changed));

    expect(after).toEqual(expect.any(String));
    expect(after).not.toBe(before);
  });

  it("is another message when another reply was chosen while the first try was on its way", async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    onSend.mockReturnValueOnce(promise).mockResolvedValueOnce(false);
    const unsent = show({ text: "Hi", replyTo: first });

    act(() => pressSend());
    act(() => unsent.change("1", { replyTo: second }));
    await act(async () => resolve(false));
    await act(async () => pressSend());

    const [before, after] = onSend.mock.calls.map(([message]) => message);
    expect(after.replyToId).toBe("m2");
    expect(after.requestId).not.toBe(before.requestId);
  });

  it("is another message with the same text once the first was sent", async () => {
    const [before, after] = await idsBeforeAndAfter(
      (unsent) => unsent.change("1", { text: "Hi" }),
      true,
    );

    expect(after).toEqual(expect.any(String));
    expect(after).not.toBe(before);
  });
});

describe("MessageInput length", () => {
  const longest = "x".repeat(CHAT_MESSAGE_MAX_LENGTH);
  const send = () => screen.getByRole("button", { name: "Send" });

  it("takes a message of exactly the limit", () => {
    show({ text: longest });

    expect(send()).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText(/characters/)).not.toBeInTheDocument();
  });

  it.each([
    ["message", null],
    ["caption", photo()],
  ])("does not count the spaces around a %s, which are not sent", async (_what, file) => {
    onSend.mockResolvedValue(true);
    show({ text: ` ${longest}\n`, file });

    expect(screen.queryByText(/characters/)).not.toBeInTheDocument();
    await act(async () => pressSend());

    expect(onSend).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: longest }));
  });

  it("does not send a message of only spaces", () => {
    show({ text: " \n " });

    expect(send()).toHaveAttribute("aria-disabled", "true");
  });

  it.each([
    ["message", null],
    ["caption", photo()],
  ])("says how long a %s may be when it is longer", (_what, file) => {
    show({ text: `${longest}x`, file });

    expect(send()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("textbox")).toBeInvalid();
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription(
      "Must be 5,000 characters or less",
    );
  });
});

describe("MessageInput where nothing can be sent", () => {
  it("shows nothing when nothing is unsent", () => {
    show({ replyTo: first }, { readOnly: true });

    expect(document.querySelector("[data-slot=message-input]")).not.toBeInTheDocument();
  });

  it("shows a photo without an empty field for its caption", () => {
    show({ file: photo() }, { readOnly: true });

    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("does not send with Enter", () => {
    show({ text: "Hi" }, { readOnly: true });

    fireEvent.keyDown(screen.getByRole("textbox", { name: "Unsent message" }), { key: "Enter" });

    expect(onSend).not.toHaveBeenCalled();
  });
});
