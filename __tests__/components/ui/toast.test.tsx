import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Toaster, toast } from "@/components/ui/toast";
import { WithMessages } from "../../helpers/render-with-messages";

async function renderDialogUnderMessages(...titles: string[]) {
  render(
    <WithMessages>
      <Dialog defaultOpen>
        <DialogContent showCloseButton={false}>
          <DialogTitle>New Chat</DialogTitle>
          <input aria-label="Group name" />
        </DialogContent>
      </Dialog>
      <Toaster />
    </WithMessages>,
  );
  act(() => titles.forEach((title) => toast.add({ title })));
  const field = screen.getByLabelText("Group name");
  await waitFor(() => expect(field).toHaveFocus());
  fireEvent.keyDown(field, { key: "F6" });
  return field;
}

function pressEscape() {
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
}

afterEach(() => act(() => toast.close()));

describe("Escape inside a message above a dialog", () => {
  it.each([
    ["the message", () => screen.getByRole("dialog", { name: "Not sent" }).focus()],
    ["its button", () => screen.getByRole("button", { name: "Close" }).focus()],
    ["the place of the messages, where F6 leads", () => {}],
  ])("closes only the message when the focus is on %s, and the next one closes the dialog", async (_where, moveOn) => {
    const field = await renderDialogUnderMessages("Not sent");
    act(moveOn);

    pressEscape();

    await waitFor(() => expect(screen.queryByText("Not sent")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "New Chat" })).toBeInTheDocument();
    expect(field).toHaveFocus();

    pressEscape();

    await waitFor(() => expect(screen.queryByText("New Chat")).not.toBeInTheDocument());
  });

  it("lets the next one close the dialog when the focus cannot go back to where it was", async () => {
    const field = await renderDialogUnderMessages("Not sent");
    field.setAttribute("disabled", "");

    pressEscape();
    await waitFor(() => expect(screen.queryByText("Not sent")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "New Chat" })).toBeInTheDocument();
    pressEscape();

    await waitFor(() => expect(screen.queryByText("New Chat")).not.toBeInTheDocument());
  });
});
