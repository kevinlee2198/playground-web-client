import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Profiler } from "react";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";

vi.mock("@/app/[locale]/game/media-actions", () => ({
  resolveUrl: vi.fn(),
  addGameMediaLink: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { AddLinkDialog } from "@/components/game/add-link-dialog";
import type { MediaSource, MediaType, UrlResolutionErrorCode } from "@/graphql/enums.generated";
import type { GameMediaNode, ResolveUrlPreview } from "@/lib/types/game-media";

function makePreview(
  overrides: Partial<ResolveUrlPreview> = {},
): ResolveUrlPreview {
  return {
    type: "VIDEO",
    source: "YOUTUBE",
    resolvedUrl: "https://youtube.com/watch?v=abc123",
    title: "Sample Video Title",
    description: "A sample description",
    thumbnailUrl: "https://img.youtube.com/vi/abc123/hqdefault.jpg",
    embedUrl: "https://www.youtube.com/embed/abc123",
    embedWidth: 560,
    embedHeight: 315,
    ...overrides,
  };
}

function makeGameMedia(overrides: Partial<GameMediaNode> = {}): GameMediaNode {
  return {
    __typename: "VideoMedia",
    id: "media-1",
    source: "YOUTUBE",
    url: "https://youtube.com/watch?v=abc123",
    thumbnailUrl: "https://img.youtube.com/vi/abc123/hqdefault.jpg",
    title: "Sample Video Title",
    description: "A sample description",
    embedUrl: "https://www.youtube.com/embed/abc123",
    embedWidth: 560,
    embedHeight: 315,
    addedBy: {
      id: "1",
      displayName: "Alice",
      username: "alice",
    },
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: null,
    ...overrides,
  } as GameMediaNode;
}

interface RenderProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onMediaAdded?: (media: GameMediaNode) => void;
}

function renderDialog(props: RenderProps = {}) {
  const onOpenChange = props.onOpenChange ?? vi.fn();
  const onMediaAdded = props.onMediaAdded ?? vi.fn();
  const open = props.open ?? true;

  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AddLinkDialog
        gameId="42"
        open={open}
        onOpenChange={onOpenChange}
        onMediaAdded={onMediaAdded}
      />
    </NextIntlClientProvider>,
  );
}

function renderProfiledDialog(onRender: () => void) {
  return render(
    <Profiler id="add-link" onRender={onRender}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <AddLinkDialog gameId="42" open onOpenChange={vi.fn()} onMediaAdded={vi.fn()} />
      </NextIntlClientProvider>
    </Profiler>,
  );
}

describe("AddLinkDialog", () => {
  it("renders URL input and Preview button when open", () => {
    renderDialog();

    expect(screen.getByLabelText(/URL/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /preview/i }),
    ).toBeInTheDocument();
  });

  it("does not render dialog content when closed", () => {
    renderDialog({ open: false });

    expect(screen.queryByLabelText(/URL/i)).not.toBeInTheDocument();
  });

  it("shows Zod validation error for invalid URL after blur", async () => {
    renderDialog();

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, { target: { value: "not-a-url" } });
    fireEvent.blur(input);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });

  it("calls resolveUrl on Preview click with valid URL", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({ success: false, message: "err" });

    renderDialog();

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });

    const previewBtn = screen.getByRole("button", { name: /preview/i });
    fireEvent.click(previewBtn);

    await waitFor(() => {
      expect(resolveUrl).toHaveBeenCalledWith(
        "https://youtube.com/watch?v=abc123",
        "42",
      );
    });
  });

  it("renders preview card after successful resolve", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({
      success: true,
      data: makePreview(),
    });

    renderDialog();

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    await waitFor(() => {
      expect(screen.getByText("Sample Video Title")).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: /add/i })).toBeInTheDocument();
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.getByText("Video")).toBeInTheDocument();
  });

  it("shows no badge in the preview for a source and a type it does not know", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({
      success: true,
      data: makePreview({ source: "RUMBLE" as MediaSource, type: "HOLOGRAM" as MediaType }),
    });
    renderDialog();
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://rumble.com/v1" },
    });

    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    expect(await screen.findByText("Sample Video Title")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="badge"]')).toBeNull();
  });

  it("shows inline error when resolveUrl returns DuplicateMediaError", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({
      success: false,
      errorType: "DuplicateMediaError",
      message: "Already exists",
    });

    renderDialog();

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });

  it("shows the server's message when the preview fails with a code it does not know", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({
      success: false,
      errorType: "UrlResolutionError",
      errorCode: "TOO_MANY_REDIRECTS" as UrlResolutionErrorCode,
      message: "raw server wording",
    });
    renderDialog();
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });

    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    expect((await screen.findByRole("alert")).textContent).toBe("raw server wording");
  });

  it.each([
    { message: "raw server wording", title: "raw server wording" },
    {
      message: undefined,
      title: "This URL cannot be added. Please check the URL and try a different one.",
    },
  ])("falls back when adding fails with a code it does not know: $title", async ({ message, title }) => {
    const { resolveUrl, addGameMediaLink } = await import("@/app/[locale]/game/media-actions");
    const { toast } = await import("@/components/ui/toast");
    vi.mocked(toast.add).mockClear();
    vi.mocked(resolveUrl).mockResolvedValue({ success: true, data: makePreview() });
    vi.mocked(addGameMediaLink).mockResolvedValue({
      success: false,
      errorType: "UrlResolutionError",
      errorCode: "TOO_MANY_REDIRECTS" as UrlResolutionErrorCode,
      message,
    });
    renderDialog();
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));
    const addButton = await screen.findByRole("button", { name: "Add" });
    await waitFor(() => expect(addButton).toBeEnabled());

    fireEvent.click(addButton);

    await waitFor(() => expect(toast.add).toHaveBeenCalled());
    expect(toast.add).toHaveBeenLastCalledWith({ title, type: "error" });
  });

  it("calls addGameMediaLink on Add click", async () => {
    const { resolveUrl, addGameMediaLink } = await import(
      "@/app/[locale]/game/media-actions"
    );
    vi.mocked(resolveUrl).mockResolvedValue({
      success: true,
      data: makePreview(),
    });
    vi.mocked(addGameMediaLink).mockResolvedValue({
      success: false,
      message: "err",
    });

    renderDialog();

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    await waitFor(() =>
      expect(screen.getByText("Sample Video Title")).toBeInTheDocument(),
    );

    const addButton = screen.getByRole("button", { name: /add/i });
    await waitFor(() => expect(addButton).toBeEnabled());
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(addGameMediaLink).toHaveBeenCalledWith(
        "https://youtube.com/watch?v=abc123",
        "42",
      );
    });
  });

  it("closes dialog and fires onMediaAdded on successful add", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    const { addGameMediaLink } = await import(
      "@/app/[locale]/game/media-actions"
    );
    const { toast } = await import("@/components/ui/toast");
    const onOpenChange = vi.fn();
    const onMediaAdded = vi.fn();
    const media = makeGameMedia();

    vi.mocked(resolveUrl).mockResolvedValue({
      success: true,
      data: makePreview(),
    });
    vi.mocked(addGameMediaLink).mockResolvedValue({
      success: true,
      gameMedia: media,
    });

    renderDialog({ onOpenChange, onMediaAdded });

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    await waitFor(() =>
      expect(screen.getByText("Sample Video Title")).toBeInTheDocument(),
    );

    const addButton = screen.getByRole("button", { name: /add/i });
    await waitFor(() => expect(addButton).toBeEnabled());
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(onMediaAdded).toHaveBeenCalledWith(media);
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(toast.add).toHaveBeenCalledWith(
        expect.objectContaining({ type: "success" }),
      );
    });
  });

  it("never says it is adding a link while it only fetches the preview", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    const resolution = Promise.withResolvers<Awaited<ReturnType<typeof resolveUrl>>>();
    vi.mocked(resolveUrl).mockReturnValue(resolution.promise);
    const sayingAdding: boolean[] = [];
    renderProfiledDialog(() =>
      sayingAdding.push(document.body.textContent?.includes("Adding...") ?? false),
    );
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));
    await waitFor(() => expect(resolveUrl).toHaveBeenCalled());

    await act(async () => resolution.resolve({ success: true, data: makePreview() }));

    expect(screen.getByText("Sample Video Title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();
    expect(sayingAdding).not.toContain(true);
  });

  it("never says it is resolving a link once adding it is refused as a duplicate", async () => {
    const { resolveUrl, addGameMediaLink } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({ success: true, data: makePreview() });
    const saved = Promise.withResolvers<Awaited<ReturnType<typeof addGameMediaLink>>>();
    vi.mocked(addGameMediaLink).mockReturnValue(saved.promise);
    let watching = false;
    const sayingResolving: boolean[] = [];
    renderProfiledDialog(() => {
      if (watching) {
        sayingResolving.push(document.body.textContent?.includes("Resolving link...") ?? false);
      }
    });
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));
    const addButton = await screen.findByRole("button", { name: "Add" });
    await waitFor(() => expect(addButton).toBeEnabled());
    watching = true;
    fireEvent.click(addButton);
    await waitFor(() => expect(addGameMediaLink).toHaveBeenCalled());

    await act(async () => saved.resolve({ success: false, errorType: "DuplicateMediaError" }));

    expect(screen.queryByText("Sample Video Title")).not.toBeInTheDocument();
    expect(sayingResolving).not.toContain(true);
  });

  it("keeps the URL and the preview until the dialog has closed", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({ success: true, data: makePreview() });
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));
    await screen.findByText("Sample Video Title");
    const cancelButton = screen.getByRole("button", { name: /cancel/i });
    await waitFor(() => expect(cancelButton).toBeEnabled());

    fireEvent.click(cancelButton);

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByLabelText(/URL/i)).toHaveValue("https://youtube.com/watch?v=abc123");
    expect(screen.getByText("Sample Video Title")).toBeInTheDocument();
  });

  it("keeps the URL and the preview after a link is added, until the dialog has closed", async () => {
    const { resolveUrl, addGameMediaLink } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({ success: true, data: makePreview() });
    vi.mocked(addGameMediaLink).mockResolvedValue({ success: true, gameMedia: makeGameMedia() });
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    fireEvent.change(screen.getByLabelText(/URL/i), {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));
    const addButton = await screen.findByRole("button", { name: "Add" });
    await waitFor(() => expect(addButton).toBeEnabled());

    fireEvent.click(addButton);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(screen.getByLabelText(/URL/i)).toHaveValue("https://youtube.com/watch?v=abc123");
    expect(screen.getByText("Sample Video Title")).toBeInTheDocument();
  });

  it("resets state when dialog closes", async () => {
    const { resolveUrl } = await import("@/app/[locale]/game/media-actions");
    vi.mocked(resolveUrl).mockResolvedValue({
      success: true,
      data: makePreview(),
    });

    const onOpenChange = vi.fn();
    const { rerender } = renderDialog({ onOpenChange });

    const input = screen.getByLabelText(/URL/i);
    fireEvent.change(input, {
      target: { value: "https://youtube.com/watch?v=abc123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /preview/i }));

    await waitFor(() =>
      expect(screen.getByText("Sample Video Title")).toBeInTheDocument(),
    );

    const cancelButton = screen.getByRole("button", { name: /cancel/i });
    await waitFor(() => expect(cancelButton).toBeEnabled());
    fireEvent.click(cancelButton);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AddLinkDialog
          gameId="42"
          open={false}
          onOpenChange={onOpenChange}
          onMediaAdded={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <AddLinkDialog
          gameId="42"
          open={true}
          onOpenChange={onOpenChange}
          onMediaAdded={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByText("Sample Video Title")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/URL/i)).toHaveValue("");
  });
});
