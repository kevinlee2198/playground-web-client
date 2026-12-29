import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../../messages/en.json";
import { GameMediaUploadPlaceholder } from "@/features/game-page/media/game-media-upload-placeholder";

function placeholder(status: "uploading" | "error", onDismiss?: () => void) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <GameMediaUploadPlaceholder filename="photo.jpg" status={status} onDismiss={onDismiss} />
    </NextIntlClientProvider>
  );
}

function renderPlaceholder(status: "uploading" | "error", onDismiss?: () => void) {
  return render(placeholder(status, onDismiss));
}

describe("GameMediaUploadPlaceholder", () => {
  it("shows the file being uploaded", () => {
    renderPlaceholder("uploading");

    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.getByText("Uploading…")).toBeInTheDocument();
  });

  it("announces the failure in the polite live region that was there while it uploaded", () => {
    const { rerender } = renderPlaceholder("uploading");
    const liveRegion = screen.getByText("Uploading…").closest("[aria-live]");
    expect(liveRegion).toHaveAttribute("aria-live", "polite");

    rerender(placeholder("error"));

    expect(screen.getByText("Upload failed").closest("[aria-live]")).toBe(liveRegion);
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(liveRegion).toHaveTextContent("Upload failed");
  });

  it("names its dismiss button after the failed file, at a 44px touch size", () => {
    const onDismiss = vi.fn();
    renderPlaceholder("error", onDismiss);

    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    expect(screen.getByText("Upload failed")).toBeInTheDocument();
    const dismiss = screen.getByRole("button", { name: "Dismiss photo.jpg" });
    expect(dismiss.className).toMatch(/size-11/);
    fireEvent.click(dismiss);
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
