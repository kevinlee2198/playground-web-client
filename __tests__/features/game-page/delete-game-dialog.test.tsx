import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const push = vi.fn();

vi.mock("@/features/game-page/actions", () => ({ deleteGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push }) }));

import { deleteGame } from "@/features/game-page/actions";
import { DeleteGameDialog } from "@/features/game-page/delete-game-dialog";
import { toast } from "@/components/ui/toast";
import { renderWithMessages } from "../../helpers/render-with-messages";

const onOpenChange = vi.fn();

function pressDelete() {
  renderWithMessages(<DeleteGameDialog gameId="7" open onOpenChange={onOpenChange} />);
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
}

describe("DeleteGameDialog", () => {
  it("leads to the list of games when the game was deleted, without a message", async () => {
    vi.mocked(deleteGame).mockResolvedValue({
      kind: "worked",
      data: { __typename: "DeleteGameResponse" },
    });

    pressDelete();

    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/games"));
    expect(deleteGame).toHaveBeenCalledExactlyOnceWith("alice", "7");
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("stays open after a failure, ready for another try", async () => {
    vi.mocked(deleteGame).mockResolvedValue({ kind: "failed" });

    pressDelete();

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(await screen.findByRole("button", { name: "Delete" })).toBeEnabled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("cannot be closed or sent twice while it is deleting", async () => {
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof deleteGame>>>();
    vi.mocked(deleteGame).mockReturnValue(answer.promise);

    pressDelete();

    const deleting = screen.getByRole("button", { name: "Deleting…" });
    expect(deleting).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.click(deleting);
    fireEvent.keyDown(deleting, { key: "Escape" });
    expect(deleteGame).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => answer.resolve({ kind: "failed" }));
  });
});
