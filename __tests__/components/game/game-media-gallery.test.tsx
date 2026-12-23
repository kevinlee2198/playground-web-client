import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/app/[locale]/game/actions", () => ({ loadGameMedia: vi.fn() }));
vi.mock("@/app/[locale]/game/media-actions", () => ({ deleteGameMedia: vi.fn() }));
vi.mock("@/app/[locale]/upload/actions", () => ({
  confirmGameMediaUpload: vi.fn(),
  requestGameMediaUpload: vi.fn(),
}));
vi.mock("@/lib/s3-upload", () => ({ uploadToS3: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/game/delete-media-dialog", () => ({
  DeleteMediaDialog: () => null,
}));
vi.mock("@/components/game/live-stream-section", () => ({
  LiveStreamSection: () => null,
}));
vi.mock("@/components/game/game-media-item", () => ({
  GameMediaItem: ({
    media,
    canDelete,
  }: {
    media: { id: string };
    canDelete: boolean;
  }) => (
    <div data-testid={`item-${media.id}`}>
      {canDelete && <button type="button">delete-{media.id}</button>}
    </div>
  ),
}));

import { loadGameMedia } from "@/app/[locale]/game/actions";
import { confirmGameMediaUpload, requestGameMediaUpload } from "@/app/[locale]/upload/actions";
import { GameVisibility, type UploadRejectionReason } from "@/graphql/enums.generated";
import { uploadToS3 } from "@/lib/s3-upload";
import { toast } from "@/components/ui/toast";
import { GameMediaGallery } from "@/components/game/game-media-gallery";
import { GameMediaSection } from "@/components/game/game-media-section";
import type { GameMediaNode, ImageMediaNode } from "@/lib/types/game-media";

function edge(id: string, addedById: string) {
  const node: ImageMediaNode = {
    __typename: "ImageMedia",
    id,
    source: "UPLOAD",
    url: `https://s3.example.com/${id}.jpg`,
    thumbnailUrl: null,
    title: id,
    addedBy: { id: addedById, displayName: `User ${addedById}`, username: `u${addedById}` },
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: null,
  };
  return { cursor: id, node };
}

function renderGallery(canModerateMedia: boolean, canContribute = false) {
  renderWithMessages(
    <GameMediaGallery
      gameId="1"
      headingId="media"
      media={[edge("own", "7"), edge("other", "8")]}
      pageInfo={{ hasNextPage: false, endCursor: null }}
      canContribute={canContribute}
      currentUserId="7"
      canModerateMedia={canModerateMedia}
      gameVisibility={GameVisibility.PUBLIC}
      onMediaAdded={vi.fn()}
      onMediaDeleted={vi.fn()}
      onMediaLoaded={vi.fn()}
    />,
  );
}

describe("GameMediaGallery delete rule", () => {
  it("without moderation, offers delete only on the viewer's own item", () => {
    renderGallery(false);
    expect(screen.getByText("delete-own")).toBeInTheDocument();
    expect(screen.queryByText("delete-other")).not.toBeInTheDocument();
  });

  it("with moderation, offers delete on every item", () => {
    renderGallery(true);
    expect(screen.getByText("delete-own")).toBeInTheDocument();
    expect(screen.getByText("delete-other")).toBeInTheDocument();
  });
});

function uploadPhotos(names: string[]) {
  cleanup();
  renderGallery(false, true);
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
  fireEvent.change(input, {
    target: { files: names.map((name) => new File(["x"], name, { type: "image/jpeg" })) },
  });
}

function uploadPhoto() {
  uploadPhotos(["photo.jpg"]);
}

describe("GameMediaGallery request-time upload errors", () => {
  const failure = {
    success: false as const,
    errorType: "InvalidInputError",
    message: "raw server wording",
    code: null,
    isAuthorizationError: false,
    retryAfterSeconds: null,
  };

  it("passes the request's uploadHeaders to uploadToS3", async () => {
    const uploadHeaders = [
      { name: "content-type", value: "image/jpeg" },
      { name: "if-none-match", value: "*" },
    ];
    vi.mocked(requestGameMediaUpload).mockResolvedValueOnce({
      success: true,
      uploadUrl: "https://s3.example.com/put",
      resourceId: "res-1",
      uploadHeaders,
    });
    vi.mocked(uploadToS3).mockResolvedValueOnce({ success: false });
    uploadPhoto();
    await waitFor(() =>
      expect(uploadToS3).toHaveBeenCalledWith(
        expect.any(File),
        "https://s3.example.com/put",
        uploadHeaders,
      ),
    );
  });

  it.each([
    [{ code: "UNSUPPORTED_FILE_TYPE" }, "Please select an image or video file"],
    [{ code: "FILE_TOO_LARGE" }, "File must be less than 10 MB"],
    [
      { errorType: "RateLimitedError", retryAfterSeconds: 30 },
      "Too many uploads. Wait a minute, then add the remaining files.",
    ],
    [
      { errorType: "UploadNotPermittedError", isAuthorizationError: true },
      "You can't add media to this game.",
    ],
    [{ code: "TARGET_NOT_ACCEPTING_MEDIA" }, "Media can't be added to this game right now."],
    [{ errorType: "UploadTargetNotFoundError" }, "This game is no longer available."],
  ])("shows the text of the reason the server refused the upload for: %o", async (reason, title) => {
    vi.mocked(toast.add).mockClear();
    vi.mocked(requestGameMediaUpload).mockResolvedValueOnce({ ...failure, ...reason });
    uploadPhoto();
    await waitFor(() => expect(toast.add).toHaveBeenCalled());
    expect(toast.add).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ title, type: "error" }),
    );
  });

  it("uses one toast id for every rate-limited file in a drop, and none for other reasons", async () => {
    vi.mocked(toast.add).mockClear();
    vi.mocked(requestGameMediaUpload)
      .mockResolvedValueOnce({ ...failure, errorType: "RateLimitedError", retryAfterSeconds: 1 })
      .mockResolvedValueOnce({ ...failure, errorType: "RateLimitedError", retryAfterSeconds: 2 });
    uploadPhotos(["a.jpg", "b.jpg"]);
    await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(toast.add).mock.calls.map(([options]) => options);
    expect(first.id).toBeTruthy();
    expect(first.id).toBe(second.id);

    vi.mocked(toast.add).mockClear();
    vi.mocked(requestGameMediaUpload).mockResolvedValueOnce({ ...failure, code: "FILE_TOO_LARGE" });
    uploadPhotos(["c.jpg"]);
    await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(1));
    expect(vi.mocked(toast.add).mock.calls[0][0]).not.toHaveProperty("id");
  });

  it("falls back to the server message for an unrecognised failure", async () => {
    vi.mocked(requestGameMediaUpload).mockResolvedValueOnce(failure);
    uploadPhoto();
    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledWith({ title: "raw server wording", type: "error" }),
    );
  });
});

describe("GameMediaGallery confirm-time rejection", () => {
  const uploadReady = {
    success: true as const,
    uploadUrl: "https://s3.example.com/put",
    resourceId: "res-1",
    uploadHeaders: [],
  };
  const confirmFailure = {
    success: false as const,
    errorType: "UploadRejectedError",
    message: "raw server wording",
    rejectionReason: null,
  };

  beforeEach(() => {
    vi.mocked(toast.add).mockClear();
    vi.mocked(requestGameMediaUpload).mockResolvedValueOnce(uploadReady);
    vi.mocked(uploadToS3).mockResolvedValueOnce({ success: true });
  });

  it("shows the content-mismatch copy when confirm is rejected", async () => {
    vi.mocked(confirmGameMediaUpload).mockResolvedValueOnce({
      ...confirmFailure,
      rejectionReason: "CONTENT_MISMATCH",
    });
    uploadPhoto();
    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledWith({
        title: "photo.jpg isn't a valid image or video file.",
        type: "error",
      }),
    );
    expect(await screen.findByRole("button", { name: "Dismiss photo.jpg" })).toBeDefined();
  });

  it("shows the general failure for a rejection reason it does not know", async () => {
    vi.mocked(confirmGameMediaUpload).mockResolvedValueOnce({
      ...confirmFailure,
      rejectionReason: "VIRUS_FOUND" as UploadRejectionReason,
    });
    uploadPhoto();
    await waitFor(() => expect(toast.add).toHaveBeenCalled());
    expect(toast.add).toHaveBeenLastCalledWith({ title: "Failed to save photo.jpg", type: "error" });
  });

  it("keeps saveFailed for other confirm failures", async () => {
    vi.mocked(confirmGameMediaUpload).mockResolvedValueOnce(confirmFailure);
    uploadPhoto();
    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledWith({ title: "Failed to save photo.jpg", type: "error" }),
    );
    expect(await screen.findByRole("button", { name: "Dismiss photo.jpg" })).toBeDefined();
  });
});

describe("GameMediaSection when more media cannot be loaded", () => {
  const nextPage = {
    edges: [edge("later", "8")],
    pageInfo: { hasNextPage: false, endCursor: null },
  };

  const livestream: GameMediaNode = {
    ...edge("live", "7").node,
    __typename: "LivestreamMedia",
    description: null,
    embedUrl: "https://example.com/embed/live",
    embedWidth: null,
    embedHeight: null,
  };

  function renderSection(nodes: GameMediaNode[], canContribute = false) {
    renderWithMessages(
      <GameMediaSection
        gameId="1"
        initialMedia={nodes.map((node) => ({ cursor: node.id, node }))}
        initialPageInfo={{ hasNextPage: true, endCursor: "page-1" }}
        canContribute={canContribute}
        currentUserId="7"
        canModerateMedia={false}
        gameVisibility={GameVisibility.PUBLIC}
      />,
    );
  }

  async function failToLoadMore(
    nodes: GameMediaNode[] = [edge("own", "7").node, edge("other", "8").node],
    canContribute = false,
  ) {
    renderSection(nodes, canContribute);
    fireEvent.click(screen.getByRole("button", { name: "Load More" }));
    return screen.findByRole("button", { name: "Try again" });
  }

  beforeEach(() => {
    vi.mocked(loadGameMedia).mockReset();
  });

  it.each([
    ["answers with a failure", () => vi.mocked(loadGameMedia).mockResolvedValueOnce(null)],
    ["is lost", () => vi.mocked(loadGameMedia).mockRejectedValueOnce(new Error("offline"))],
  ])("shows the error below what is loaded when the request %s", async (_case, fail) => {
    fail();

    await failToLoadMore();

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByTestId("item-own")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
  });

  it("does not say that there is no media when the first page held only a livestream", async () => {
    vi.mocked(loadGameMedia).mockResolvedValueOnce(null);

    await failToLoadMore([livestream], true);

    expect(screen.queryByText("No media yet")).not.toBeInTheDocument();
  });

  it("keeps the section while nothing is loaded but a page is left", () => {
    renderSection([]);

    expect(screen.getByRole("heading", { name: "Photos & Videos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load More" })).toBeInTheDocument();
  });

  it("loads the same page on a retry, and moves the focus to the last item loaded before it", async () => {
    vi.mocked(loadGameMedia).mockResolvedValueOnce(null).mockResolvedValueOnce(nextPage);
    const retry = await failToLoadMore();
    retry.focus();

    fireEvent.click(retry);

    expect(await screen.findByTestId("item-later")).toBeInTheDocument();
    expect(screen.getByTestId("item-own")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("item-other").parentElement).toHaveFocus();
    expect(vi.mocked(loadGameMedia).mock.calls).toEqual([
      ["1", 12, "page-1"],
      ["1", 12, "page-1"],
    ]);
  });

  it("moves the focus to the heading when the gallery had no item before the retry", async () => {
    vi.mocked(loadGameMedia).mockResolvedValueOnce(null).mockResolvedValueOnce(nextPage);
    const retry = await failToLoadMore([livestream]);
    retry.focus();

    fireEvent.click(retry);

    expect(await screen.findByTestId("item-later")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Photos & Videos" })).toHaveFocus();
  });

  it("keeps the error when the retry fails too", async () => {
    vi.mocked(loadGameMedia).mockResolvedValue(null);
    const retry = await failToLoadMore();

    fireEvent.click(retry);

    await waitFor(() => expect(loadGameMedia).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong"),
    );
  });
});
