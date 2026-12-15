import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { DiscardChangesDialog } from "@/components/game/discard-changes-dialog";

function renderDialog() {
  const onKeepEditing = vi.fn();
  const onDiscard = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <DiscardChangesDialog
        open
        onKeepEditing={onKeepEditing}
        onDiscard={onDiscard}
        finalFocus={() => true}
      />
    </NextIntlClientProvider>,
  );
  return { onKeepEditing, onDiscard };
}

async function findKeepEditingWithFocus() {
  const keepEditing = await screen.findByRole("button", { name: "Keep Editing" });
  await waitFor(() => expect(keepEditing).toHaveFocus());
  return keepEditing;
}

describe("DiscardChangesDialog", () => {
  it("is an alert dialog named by its title and described by its text", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: "Discard this game?" });

    expect(dialog).toHaveAccessibleDescription("What you’ve entered will be lost.");
  });

  it("puts Keep Editing first and focuses it, with Discard destructive and both 44px tall", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: "Discard this game?" });
    const buttons = within(dialog).getAllByRole("button");

    expect(buttons.map((button) => button.textContent)).toEqual(["Keep Editing", "Discard"]);
    const [keepEditing, discard] = buttons;
    await waitFor(() => expect(keepEditing).toHaveFocus());
    expect(discard.className).toMatch(/text-destructive/);
    expect(keepEditing.className).toMatch(/min-h-11/);
    expect(discard.className).toMatch(/min-h-11/);
  });

  it("Keep Editing calls onKeepEditing only", async () => {
    const { onKeepEditing, onDiscard } = renderDialog();

    fireEvent.click(await screen.findByRole("button", { name: "Keep Editing" }));

    expect(onKeepEditing).toHaveBeenCalledTimes(1);
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("Escape calls onKeepEditing only", async () => {
    const { onKeepEditing, onDiscard } = renderDialog();
    const keepEditing = await findKeepEditingWithFocus();

    fireEvent.keyDown(keepEditing, { key: "Escape" });

    expect(onKeepEditing).toHaveBeenCalledTimes(1);
    expect(onDiscard).not.toHaveBeenCalled();
  });

  it("Discard calls onDiscard only", async () => {
    const { onKeepEditing, onDiscard } = renderDialog();

    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));

    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onKeepEditing).not.toHaveBeenCalled();
  });
});
