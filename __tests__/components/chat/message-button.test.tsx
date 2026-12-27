import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { createDirectMessage, addToast, router } = vi.hoisted(() => ({
  createDirectMessage: vi.fn(),
  addToast: vi.fn(),
  router: { push: vi.fn(), refresh: vi.fn() },
}));

vi.mock("@/app/[locale]/chat/actions", () => ({ createDirectMessage }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));

import { MessageButton } from "@/components/chat/message-button";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it.each([
  {
    errorType: "MutualFollowRequiredError",
    title: "That's no longer possible. This page now shows the latest.",
    refreshes: 1,
  },
  { errorType: "GRAPHQL_ERROR", title: "Something went wrong. Try again.", refreshes: 0 },
])(
  "says $title after $errorType, never the server's text",
  async ({ errorType, title, refreshes }) => {
    createDirectMessage.mockResolvedValue({ success: false, errorType, message: "The server's text" });
    renderWithMessages(<MessageButton userId="ben" />);
    const button = screen.getByRole("button", { name: "Message" });

    fireEvent.click(button);

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledExactlyOnceWith({ title, type: "error" }),
    );
    expect(router.refresh).toHaveBeenCalledTimes(refreshes);
    await waitFor(() => expect(button).toBeEnabled());
  },
);
