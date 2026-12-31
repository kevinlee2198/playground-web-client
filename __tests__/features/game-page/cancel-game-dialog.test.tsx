import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/game-page/actions", () => ({ cancelGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { cancelGame } from "@/features/game-page/actions";
import { CancelGameDialog } from "@/features/game-page/cancel-game-dialog";
import { toast } from "@/components/ui/toast";
import { renderWithMessages } from "../../helpers/render-with-messages";

const onOpenChange = vi.fn();
const worked = {
  kind: "worked",
  data: { __typename: "CancelGameResponse" },
} as const;

const note = () => screen.getByRole("textbox", { name: "Why? (optional)" });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function openWith(typed: string) {
  renderWithMessages(<CancelGameDialog gameId="7" open onOpenChange={onOpenChange} />);
  fireEvent.change(note(), { target: { value: typed } });
}

beforeEach(() => {
  vi.mocked(cancelGame).mockReset().mockResolvedValue(worked);
});

describe("CancelGameDialog", () => {
  it.each([
    ["the note", " The field is under water ", "The field is under water"],
    ["no note when nothing was written", "", undefined],
    ["no note for spaces alone", "  ", undefined],
  ])("sends %s, and closes without a message", async (_what, typed, sent) => {
    openWith(typed);
    expect(screen.getByRole("alertdialog", { name: "Cancel this game?" })).toHaveTextContent(
      "Everybody who is in, waits or has not answered is told.",
    );
    expect(cancelGame).not.toHaveBeenCalled();

    press("Cancel the game");

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
    expect(cancelGame).toHaveBeenCalledExactlyOnceWith("alice", { gameId: "7", note: sent });
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("sends nothing when the person keeps the game", () => {
    openWith("The field is under water");

    press("Keep the game");

    expect(onOpenChange.mock.lastCall![0]).toBe(false);
    expect(cancelGame).not.toHaveBeenCalled();
  });

  it("asks for a shorter note, and sends nothing", async () => {
    openWith("a".repeat(1001));
    await waitFor(() => expect(note()).toHaveFocus());
    screen.getByRole("button", { name: "Cancel the game" }).focus();

    press("Cancel the game");

    expect(await screen.findByRole("alert")).toHaveTextContent("Must be 1,000 characters or less");
    expect(note()).toHaveFocus();
    expect(cancelGame).not.toHaveBeenCalled();
  });

  it("keeps the note after a failure, ready for another try", async () => {
    vi.mocked(cancelGame).mockResolvedValue({ kind: "failed" });
    openWith("The field is under water");

    press("Cancel the game");

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(note()).toHaveValue("The field is under water");
    expect(await screen.findByRole("button", { name: "Cancel the game" })).toBeEnabled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("cannot be closed or sent twice while it is cancelling", async () => {
    const answer = Promise.withResolvers<Awaited<ReturnType<typeof cancelGame>>>();
    vi.mocked(cancelGame).mockReturnValue(answer.promise);
    openWith("");

    press("Cancel the game");

    const cancelling = await screen.findByRole("button", { name: "Cancelling…" });
    expect(cancelling).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Keep the game" })).toBeDisabled();
    fireEvent.click(cancelling);
    fireEvent.keyDown(cancelling, { key: "Escape" });
    expect(cancelGame).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => answer.resolve({ kind: "failed" }));
  });
});
