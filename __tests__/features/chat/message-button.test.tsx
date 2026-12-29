import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { createDirectMessage, addToast, push } = vi.hoisted(() => ({
  createDirectMessage: vi.fn(),
  addToast: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/components/chat/actions", () => ({ createDirectMessage }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }));

import { MessageButton } from "@/components/chat/message-button";

function pressMessage() {
  renderWithMessages(<MessageButton userId="ben" />);
  const button = screen.getByRole("button", { name: "Message" });
  fireEvent.click(button);
  return button;
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("opens the chat with the person", async () => {
  createDirectMessage.mockResolvedValue({ kind: "worked", data: { chatRoom: { id: "room" } } });

  pressMessage();

  await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/chat?room=room"));
  expect(createDirectMessage).toHaveBeenCalledExactlyOnceWith(null, "ben");
  expect(addToast).not.toHaveBeenCalled();
});

it("can be focused while it sends, and be pressed again when no answer came", async () => {
  const answer = Promise.withResolvers<never>();
  createDirectMessage.mockReturnValue(answer.promise);

  const button = pressMessage();
  await waitFor(() => expect(button).toHaveAttribute("aria-disabled", "true"));
  expect(button).not.toHaveAttribute("disabled");
  answer.reject(new Error("Failed to fetch"));

  await waitFor(() =>
    expect(addToast).toHaveBeenCalledExactlyOnceWith({
      title: "Something went wrong. Try again.",
      type: "error",
    }),
  );
  await waitFor(() => expect(button).toBeEnabled());
  expect(push).not.toHaveBeenCalled();
});
