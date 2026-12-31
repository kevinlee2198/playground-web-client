import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { startTransition, type ComponentProps } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { MADE_UP_TOKEN } from "../../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../../helpers/render-with-messages";

vi.mock("@/features/game-page/reads/read-game-media", () => ({ readGameMedia: vi.fn() }));
vi.mock("@/features/game-page/media/media-actions", () => ({
  addGameMediaLink: vi.fn(),
  deleteGameMedia: vi.fn(),
  resolveUrl: vi.fn(),
}));
vi.mock("@/lib/upload/actions", () => ({
  confirmGameMediaUpload: vi.fn(),
  requestGameMediaUpload: vi.fn(),
}));
vi.mock("@/features/report/actions", () => ({ report: vi.fn() }));
vi.mock("@/lib/upload/s3-upload", () => ({ uploadToS3: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/features/game-page/media/game-media-item", () => ({
  GameMediaItem: ({
    media,
    canDelete,
    onDelete,
    onReport,
  }: {
    media: { id: string };
    canDelete: boolean;
    onDelete: (mediaId: string, opener: HTMLButtonElement) => void;
    onReport?: () => void;
  }) => (
    <div data-testid={`item-${media.id}`}>
      {canDelete && (
        <button type="button" onClick={(event) => onDelete(media.id, event.currentTarget)}>
          delete-{media.id}
        </button>
      )}
      {onReport && (
        <button type="button" onClick={onReport}>
          report-{media.id}
        </button>
      )}
    </div>
  ),
}));

import { deleteGameMedia } from "@/features/game-page/media/media-actions";
import { report } from "@/features/report/actions";
import { confirmGameMediaUpload, requestGameMediaUpload } from "@/lib/upload/actions";
import { readGameMedia } from "@/features/game-page/reads/read-game-media";
import { GameVisibility } from "@/graphql/enums.generated";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import { uploadToS3 } from "@/lib/upload/s3-upload";
import { toast } from "@/components/ui/toast";
import { GameMediaSection } from "@/features/game-page/media/game-media-section";
import type { GameMediaFragment } from "@/features/game-page/media/game-media.generated";

function edge(id: string, addedById: string) {
  const node: GameMediaFragment = {
    __typename: "ImageMedia",
    id,
    source: "UPLOAD",
    url: `https://s3.example.com/${id}.jpg`,
    thumbnailUrl: null,
    title: id,
    addedBy: { id: addedById },
  };
  return { cursor: id, node };
}

type MediaAnswer = Awaited<ReturnType<typeof readGameMedia>>;

const FAILED = "Something went wrong. Try again.";

const media = [edge("own", "7"), edge("other", "8")];
const firstPage = { hasNextPage: true, endCursor: "other" };
const lastPage = { hasNextPage: false, endCursor: null };

function loaded(id: string, pageInfo: ForwardPageInfo = lastPage): MediaAnswer {
  return { kind: "loaded", data: { edges: [edge(id, "7")], pageInfo } };
}

function section(overrides: Partial<ComponentProps<typeof GameMediaSection>> = {}) {
  return (
    <GameMediaSection
      game={{ id: "1", shareToken: MADE_UP_TOKEN }}
      initialMedia={media}
      initialPageInfo={lastPage}
      canContribute
      currentUserId="7"
      canModerateMedia={false}
      gameVisibility={GameVisibility.PUBLIC}
      {...overrides}
    />
  );
}

function shownItems() {
  return screen.queryAllByTestId(/^item-/).map((item) => item.dataset.testid);
}

async function changeSomethingElsewhere() {
  const elsewhere = Promise.withResolvers<void>();
  onTestFinished(() => act(async () => elsewhere.resolve()));
  await act(async () => startTransition(() => elsewhere.promise));
}

beforeEach(() => {
  vi.mocked(readGameMedia).mockReset();
});

describe("GameMediaSection delete rule", () => {
  it("without moderation, offers delete only on the viewer's own item", () => {
    renderWithMessages(section({ canModerateMedia: false }));
    expect(screen.getByText("delete-own")).toBeInTheDocument();
    expect(screen.queryByText("delete-other")).not.toBeInTheDocument();
  });

  it("with moderation, offers delete on every item", () => {
    renderWithMessages(section({ canModerateMedia: true }));
    expect(screen.getByText("delete-own")).toBeInTheDocument();
    expect(screen.getByText("delete-other")).toBeInTheDocument();
  });
});

describe("GameMediaSection reporting", () => {
  const reportButtons = () => screen.queryAllByText(/^report-/).map((button) => button.textContent);

  it("offers it on everything but the viewer's own", () => {
    renderWithMessages(section());

    expect(reportButtons()).toEqual(["report-other"]);
  });

  it("does not offer it to a visitor", () => {
    renderWithMessages(section({ currentUserId: null, canContribute: false }));

    expect(reportButtons()).toEqual([]);
  });

  it.each([
    ["ImageMedia", "picture"],
    ["VideoMedia", "video"],
    ["LinkMedia", "link"],
  ] as const)("reports a %s as a %s, and offers no block, because nobody is named", async (typename, thing) => {
    vi.mocked(report).mockResolvedValue({ kind: "worked", data: { __typename: "ReportResponse" } });
    const { cursor, node } = edge("other", "8");
    const shown = { ...node, __typename: typename, embedUrl: null } as GameMediaFragment;
    renderWithMessages(section({ initialMedia: [{ cursor, node: shown }] }));

    fireEvent.click(screen.getByText("report-other"));
    expect(screen.getByRole("dialog", { name: `Report this ${thing}` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "An intimate picture" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send" })));

    expect(report).toHaveBeenLastCalledWith(
      "alice",
      expect.objectContaining({ subject: { gameMediaId: "other" }, shareToken: MADE_UP_TOKEN }),
    );
    expect(screen.getByText(/^Thank you\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Block/ })).not.toBeInTheDocument();
  });
});

describe("GameMediaSection when the page is read again", () => {
  async function loadMore() {
    vi.mocked(readGameMedia).mockResolvedValueOnce(loaded("later"));
    fireEvent.click(screen.getByRole("button", { name: "Load More" }));
    await screen.findByTestId("item-later");
  }

  it("shows what the new page brings and keeps what was loaded later", async () => {
    const { rerender } = renderWithMessages(section({ initialPageInfo: firstPage }));
    await loadMore();

    rerender(
      section({ initialMedia: [edge("new", "8"), ...media], initialPageInfo: firstPage }),
    );

    expect(shownItems()).toEqual(["item-new", "item-own", "item-other", "item-later"]);
    expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
  });

  it("ignores entries that belong behind a list that is no longer shown", async () => {
    const answer = Promise.withResolvers<MediaAnswer>();
    onTestFinished(() => answer.resolve({ kind: "failed" }));
    vi.mocked(readGameMedia).mockReturnValueOnce(answer.promise);
    const { rerender } = renderWithMessages(section({ initialPageInfo: firstPage }));
    fireEvent.click(screen.getByRole("button", { name: "Load More" }));
    rerender(
      section({
        initialMedia: [edge("other", "8"), edge("later", "8")],
        initialPageInfo: { hasNextPage: true, endCursor: "later" },
      }),
    );

    await act(async () => answer.resolve(loaded("later")));

    expect(shownItems()).toEqual(["item-other", "item-later"]);
    expect(screen.getByRole("button", { name: "Load More" })).toBeEnabled();
  });

  it("takes away an entry that was loaded later when it is deleted", async () => {
    vi.mocked(deleteGameMedia).mockResolvedValue({
      kind: "worked",
      data: { __typename: "DeleteGameMediaResponse" },
    });
    renderWithMessages(section({ initialPageInfo: firstPage }));
    await loadMore();

    fireEvent.click(screen.getByText("delete-later"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(shownItems()).toEqual(["item-own", "item-other"]));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("drops what was loaded later when a deletion is refused, and closes the question", async () => {
    vi.mocked(deleteGameMedia).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    renderWithMessages(section({ initialPageInfo: firstPage }));
    await loadMore();

    fireEvent.click(screen.getByText("delete-own"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(shownItems()).toEqual(["item-own", "item-other"]));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Load More" })).toBeInTheDocument();
  });

  it("drops what was loaded later when a report is refused, and closes the dialog", async () => {
    vi.mocked(report).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    renderWithMessages(section({ initialPageInfo: firstPage }));
    await loadMore();

    fireEvent.click(screen.getByText("report-other"));
    fireEvent.click(screen.getByRole("radio", { name: "An intimate picture" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(shownItems()).toEqual(["item-own", "item-other"]));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes the add-link dialog for good when media can no longer be added", async () => {
    const { rerender } = renderWithMessages(section());
    fireEvent.click(screen.getByRole("button", { name: "Add Link" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    rerender(section({ canContribute: false }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Photos & Videos" }).parentElement).toHaveFocus(),
    );

    rerender(section());

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

it("moves the focus from Load More to the last entry that was there when the last page arrives", async () => {
  vi.mocked(readGameMedia).mockResolvedValueOnce(loaded("later"));
  renderWithMessages(section({ initialPageInfo: firstPage }));
  const loadMore = screen.getByRole("button", { name: "Load More" });
  loadMore.focus();

  fireEvent.click(loadMore);

  await screen.findByTestId("item-later");
  expect(loadMore).not.toBeInTheDocument();
  expect(screen.getByTestId("item-other").parentElement).toHaveFocus();
});

describe("GameMediaSection when media is deleted", () => {
  type Deleted = Awaited<ReturnType<typeof deleteGameMedia>>;

  function pressDelete() {
    fireEvent.click(screen.getByText("delete-own"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  }

  beforeEach(() => {
    vi.mocked(toast.add).mockClear();
    vi.mocked(deleteGameMedia).mockReset();
  });

  it("takes the entry away, without a message, and moves the focus to the heading", async () => {
    vi.mocked(deleteGameMedia).mockResolvedValue({
      kind: "worked",
      data: { __typename: "DeleteGameMediaResponse" },
    });
    renderWithMessages(section());

    pressDelete();

    await waitFor(() => expect(shownItems()).toEqual(["item-other"]));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteGameMedia).toHaveBeenCalledExactlyOnceWith("alice", "own");
    expect(toast.add).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Photos & Videos" }).parentElement).toHaveFocus(),
    );
  });

  it("the delete question stays open after a failure and cannot be closed while it is sent", async () => {
    const answer = Promise.withResolvers<Deleted>();
    onTestFinished(() => answer.resolve({ kind: "failed" }));
    vi.mocked(deleteGameMedia).mockReturnValue(answer.promise);
    renderWithMessages(section());

    pressDelete();

    const question = screen.getByRole("alertdialog");
    const deleteButton = screen.getByRole("button", { name: "Delete" });
    expect(deleteButton).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(question, { key: "Escape" });
    fireEvent.click(deleteButton);
    expect(question).toHaveAttribute("data-open");
    expect(deleteGameMedia).toHaveBeenCalledOnce();

    await act(async () => answer.resolve({ kind: "failed" }));

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: FAILED, type: "error" });
    expect(question).toHaveAttribute("data-open");
    expect(shownItems()).toEqual(["item-own", "item-other"]);

    fireEvent.keyDown(question, { key: "Escape" });

    await waitFor(() => expect(question).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("delete-own")).toHaveFocus());
  });

  it("closes the question for good when the entry is gone", async () => {
    const { rerender } = renderWithMessages(section());
    fireEvent.click(screen.getByText("delete-own"));

    rerender(section({ initialMedia: [edge("other", "8")] }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    rerender(section({ initialMedia: [...media] }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("GameMediaSection when files are uploaded", () => {
  type Confirmed = Awaited<ReturnType<typeof confirmGameMediaUpload>>;

  const confirmed: Confirmed = {
    kind: "worked",
    data: { __typename: "ConfirmGameMediaUploadResponse" },
  };
  const inputError = {
    kind: "refused",
    error: { __typename: "InputError", reference: "reference-1" },
  } as const;

  function photo(name: string) {
    return new File(["x"], name, { type: "image/jpeg" });
  }

  function video(name: string) {
    return new File(["x"], name, { type: "video/mp4" });
  }

  function choose(...files: File[]) {
    fireEvent.change(document.querySelector("input[type=file]")!, { target: { files } });
  }

  function uploadButtons() {
    return screen.getAllByRole("button", { name: "Upload media" });
  }

  async function uploadsAreDone() {
    await waitFor(() =>
      uploadButtons().forEach((button) => expect(button).not.toHaveAttribute("aria-disabled", "true")),
    );
  }

  function answerRequests(answer: (position: number) => Awaited<ReturnType<typeof requestGameMediaUpload>> | null) {
    let position = 0;
    vi.mocked(requestGameMediaUpload).mockImplementation(async () => {
      position += 1;
      return (
        answer(position) ?? {
          kind: "worked",
          data: {
            __typename: "RequestUploadResponse",
            uploadUrl: "https://s3.example.com/put",
            resourceId: `resource-${position}`,
            uploadHeaders: [],
          },
        }
      );
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    answerRequests(() => null);
    vi.mocked(uploadToS3).mockResolvedValue({ success: true });
    vi.mocked(confirmGameMediaUpload).mockResolvedValue(confirmed);
  });

  it("sends the file for the page's person and leaves the photo to the page", async () => {
    renderWithMessages(section());

    choose(photo("photo.jpg"));

    expect(screen.getByText("photo.jpg")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("photo.jpg")).not.toBeInTheDocument());
    expect(requestGameMediaUpload).toHaveBeenCalledExactlyOnceWith(
      "alice",
      { mimeType: "image/jpeg", size: 1 },
      "1",
    );
    expect(confirmGameMediaUpload).toHaveBeenCalledExactlyOnceWith("alice", "resource-1");
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("ten failed files show one message, and each its own placeholder", async () => {
    answerRequests(() => ({ kind: "failed" }));
    renderWithMessages(section());

    choose(...Array.from({ length: 10 }, (_, index) => photo(`photo-${index}.jpg`)));
    await uploadsAreDone();

    expect(screen.getAllByText("Upload failed")).toHaveLength(10);
    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: FAILED, type: "error" });
  });

  it("shows the message of the first file that failed", async () => {
    answerRequests((position) => {
      if (position === 2) return inputError;
      if (position === 3) return { kind: "failed" };
      return null;
    });
    renderWithMessages(section());

    choose(photo("a.jpg"), photo("b.jpg"), photo("c.jpg"));
    await uploadsAreDone();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "This file can't be used. Choose another one.",
      type: "error",
    });
  });

  it("says nothing when a different person is signed in", async () => {
    answerRequests(() => ({ kind: "differentPerson" }));
    renderWithMessages(section());

    choose(photo("a.jpg"));
    await uploadsAreDone();

    expect(screen.getByText("Upload failed")).toBeInTheDocument();
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("a file that worked is not marked when another failed", async () => {
    vi.mocked(confirmGameMediaUpload).mockImplementation(async (_owner, resourceId) => {
      if (resourceId === "resource-2") throw new Error("offline");
      return confirmed;
    });
    renderWithMessages(section());

    choose(photo("good.jpg"), photo("bad.jpg"));
    await uploadsAreDone();

    expect(screen.queryByText("good.jpg")).not.toBeInTheDocument();
    expect(screen.getAllByText("Upload failed")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss bad.jpg" }));
    expect(screen.queryByText("bad.jpg")).not.toBeInTheDocument();
  });

  it("a photo that worked is shown while another is still uploading", async () => {
    const slow = Promise.withResolvers<Confirmed>();
    onTestFinished(() => slow.resolve(confirmed));
    vi.mocked(confirmGameMediaUpload).mockImplementation(async (_owner, resourceId) =>
      resourceId === "resource-1" ? slow.promise : confirmed,
    );
    const { rerender } = renderWithMessages(section());

    choose(photo("slow.jpg"), photo("quick.jpg"));
    expect(screen.getByText("quick.jpg")).toBeInTheDocument();

    await waitFor(() => expect(screen.queryByText("quick.jpg")).not.toBeInTheDocument());
    rerender(section({ initialMedia: [edge("quick", "7"), ...media] }));
    expect(shownItems()).toEqual(["item-quick", "item-own", "item-other"]);
    expect(screen.getByText("slow.jpg")).toBeInTheDocument();
    expect(uploadButtons()).toHaveLength(2);
    for (const button of uploadButtons()) {
      expect(button).toHaveAttribute("aria-disabled", "true");
    }

    await act(async () => slow.resolve(confirmed));

    expect(screen.queryByText("slow.jpg")).not.toBeInTheDocument();
    await uploadsAreDone();
  });

  it("sends the second video only when the first is confirmed, and shows both from the start", async () => {
    const first = Promise.withResolvers<Confirmed>();
    onTestFinished(() => first.resolve(confirmed));
    vi.mocked(confirmGameMediaUpload).mockReturnValueOnce(first.promise);
    renderWithMessages(section());

    choose(video("first.mp4"), video("second.mp4"));
    await waitFor(() => expect(confirmGameMediaUpload).toHaveBeenCalledOnce());

    expect(screen.getByText("first.mp4")).toBeInTheDocument();
    expect(screen.getByText("second.mp4")).toBeInTheDocument();
    expect(requestGameMediaUpload).toHaveBeenCalledOnce();

    await act(async () => first.resolve(confirmed));
    await uploadsAreDone();

    expect(vi.mocked(confirmGameMediaUpload).mock.calls).toEqual([
      ["alice", "resource-1"],
      ["alice", "resource-2"],
    ]);
  });

  it("sends photos together, also beside a video", async () => {
    const stored = Promise.withResolvers<{ success: boolean }>();
    onTestFinished(() => stored.resolve({ success: true }));
    vi.mocked(uploadToS3).mockReturnValue(stored.promise);
    renderWithMessages(section());

    choose(video("a.mp4"), photo("b.jpg"), photo("c.jpg"));

    await waitFor(() =>
      expect(vi.mocked(uploadToS3).mock.calls.map(([file]) => file.name)).toEqual([
        "a.mp4",
        "b.jpg",
        "c.jpg",
      ]),
    );
    await act(async () => stored.resolve({ success: true }));
    await uploadsAreDone();
  });

  it("sends the second video also when the first fails", async () => {
    answerRequests((position) => (position === 1 ? { kind: "failed" } : null));
    renderWithMessages(section());

    choose(video("first.mp4"), video("second.mp4"));
    await uploadsAreDone();

    expect(confirmGameMediaUpload).toHaveBeenCalledExactlyOnceWith("alice", "resource-2");
    expect(screen.queryByText("second.mp4")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dismiss first.mp4" })).toBeInTheDocument();
  });
});

describe("GameMediaSection when more media is loaded", () => {
  it("adds it below what is shown, and keeps the focus on Load More", async () => {
    const answer = Promise.withResolvers<MediaAnswer>();
    vi.mocked(readGameMedia).mockReturnValueOnce(answer.promise);
    renderWithMessages(section({ initialPageInfo: firstPage }));
    const loadMore = screen.getByRole("button", { name: "Load More" });
    loadMore.focus();

    fireEvent.click(loadMore);
    fireEvent.click(loadMore);

    expect(loadMore).toHaveAttribute("aria-disabled", "true");
    expect(loadMore.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
    expect(loadMore).toHaveFocus();
    expect(readGameMedia).toHaveBeenCalledExactlyOnceWith({
      gameId: "1",
      token: MADE_UP_TOKEN,
      after: "other",
    });

    await act(async () =>
      answer.resolve(loaded("later", { hasNextPage: true, endCursor: "later" })),
    );

    expect(shownItems()).toEqual(["item-own", "item-other", "item-later"]);
    expect(loadMore).not.toHaveAttribute("aria-disabled", "true");
    expect(loadMore).toHaveFocus();
  });

  it("goes on from the last page loaded, also while a change elsewhere is running", async () => {
    vi.mocked(readGameMedia)
      .mockResolvedValueOnce(loaded("later", { hasNextPage: true, endCursor: "later" }))
      .mockResolvedValueOnce(loaded("last"));
    renderWithMessages(section({ initialPageInfo: firstPage }));
    await changeSomethingElsewhere();

    const loadMore = screen.getByRole("button", { name: "Load More" });
    await act(async () => fireEvent.click(loadMore));
    await act(async () => fireEvent.click(loadMore));

    expect(shownItems()).toEqual(["item-own", "item-other", "item-later", "item-last"]);
    expect(readGameMedia).toHaveBeenLastCalledWith({
      gameId: "1",
      token: MADE_UP_TOKEN,
      after: "later",
    });
  });
});

describe("GameMediaSection when more media cannot be loaded", () => {
  async function failToLoadMore(initialMedia = media) {
    renderWithMessages(section({ initialMedia, initialPageInfo: firstPage }));
    fireEvent.click(screen.getByRole("button", { name: "Load More" }));
    return screen.findByRole("button", { name: "Try again" });
  }

  it.each([
    { kind: "failed", text: "Something went wrong" },
    { kind: "notFound", text: "Something went wrong" },
    { kind: "signIn", text: "Sign in, then try again." },
  ] as const)("says so below what is loaded: $kind", async ({ kind, text }) => {
    vi.mocked(readGameMedia).mockResolvedValueOnce({ kind });

    await failToLoadMore();

    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByTestId("item-own")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
  });

  it("takes the error away when the page brings the end of the list", async () => {
    vi.mocked(readGameMedia).mockResolvedValueOnce({ kind: "failed" });
    const { rerender } = renderWithMessages(section({ initialPageInfo: firstPage }));
    fireEvent.click(screen.getByRole("button", { name: "Load More" }));
    await screen.findByRole("button", { name: "Try again" });

    rerender(section({ initialMedia: [...media] }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("does not say that there is no media while a page is left", async () => {
    vi.mocked(readGameMedia).mockResolvedValueOnce({ kind: "failed" });

    await failToLoadMore([]);

    expect(screen.queryByText("No media yet")).not.toBeInTheDocument();
  });

  it("keeps the section while nothing is loaded but a page is left", () => {
    renderWithMessages(
      section({ initialMedia: [], initialPageInfo: firstPage, canContribute: false }),
    );

    expect(screen.getByRole("heading", { name: "Photos & Videos" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load More" })).toBeInTheDocument();
  });

  it("loads the same page on a retry, and moves the focus to the last item loaded before it", async () => {
    vi.mocked(readGameMedia).mockResolvedValueOnce({ kind: "failed" }).mockResolvedValueOnce(loaded("later"));
    const retry = await failToLoadMore();
    retry.focus();

    fireEvent.click(retry);

    expect(await screen.findByTestId("item-later")).toBeInTheDocument();
    expect(screen.getByTestId("item-own")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("item-other").parentElement).toHaveFocus();
    expect(vi.mocked(readGameMedia).mock.calls).toEqual([
      [{ gameId: "1", token: MADE_UP_TOKEN, after: "other" }],
      [{ gameId: "1", token: MADE_UP_TOKEN, after: "other" }],
    ]);
  });

  it("moves the focus to the heading when the gallery had no item before the retry", async () => {
    vi.mocked(readGameMedia).mockResolvedValueOnce({ kind: "failed" }).mockResolvedValueOnce(loaded("later"));
    const retry = await failToLoadMore([]);
    retry.focus();

    fireEvent.click(retry);

    expect(await screen.findByTestId("item-later")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Photos & Videos" }).parentElement).toHaveFocus();
  });

  it("moves the focus from Load More to Try again", async () => {
    vi.mocked(readGameMedia).mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(section({ initialPageInfo: firstPage }));
    const loadMore = screen.getByRole("button", { name: "Load More" });
    loadMore.focus();

    fireEvent.click(loadMore);

    expect(await screen.findByRole("button", { name: "Try again" })).toHaveFocus();
  });

  it("says so again when the retry fails, and can be pressed again at once, also while a change elsewhere is running", async () => {
    vi.mocked(readGameMedia).mockResolvedValue({ kind: "failed" });
    await changeSomethingElsewhere();

    const retry = await failToLoadMore();
    fireEvent.click(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");
    await act(async () => {});

    expect(retry).toBeInTheDocument();
    expect(readGameMedia).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(retry).toHaveAttribute("aria-busy", "false");
    expect(retry).not.toHaveAttribute("aria-disabled", "true");
  });
});
