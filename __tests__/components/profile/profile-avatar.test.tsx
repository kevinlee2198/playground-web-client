import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { pressOutsideDialog } from "../../helpers/press-outside";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/app/[locale]/upload/actions", () => ({
  confirmUpload: vi.fn(),
  deleteResource: vi.fn(),
  requestProfilePictureUpload: vi.fn(),
}));
vi.mock("@/lib/s3-upload", () => ({ uploadToS3: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  AvatarImage: ({ src, alt }: { src?: string; alt: string }) =>
    src ? <span role="img" aria-label={alt} data-src={src} /> : null,
  AvatarFallback: () => null,
}));

import {
  confirmUpload,
  deleteResource,
  requestProfilePictureUpload,
} from "@/app/[locale]/upload/actions";
import { ProfileAvatar } from "@/components/profile/profile-avatar";
import type { ProfileAvatarFragment } from "@/components/profile/profile-avatar.generated";
import { toast } from "@/components/ui/toast";
import { uploadToS3 } from "@/lib/s3-upload";

type Picture = ProfileAvatarFragment["profilePicture"];
type Confirmed = Awaited<ReturnType<typeof confirmUpload>>;
type Deleted = Awaited<ReturnType<typeof deleteResource>>;

const FAILED = "Something went wrong. Try again.";

function image(id: string): Picture {
  return {
    __typename: "ImageResource",
    id,
    downloadUrl: `https://s3.example.com/${id}.png`,
    thumbnailUrl: null,
  };
}

function avatar(profilePicture: Picture) {
  return (
    <ProfileAvatar
      user={{
        firstName: "Ada",
        lastName: "Lovelace",
        displayName: "Ada",
        profilePicture,
      }}
    />
  );
}

function shownPicture() {
  return screen.queryByRole("img", { name: "Ada", hidden: true })?.dataset.src ?? null;
}

async function choose(container: HTMLElement) {
  const file = new File(["data"], "new.png", { type: "image/png" });
  screen.getByRole("button", { name: "Upload photo" }).focus();
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
  const picture = (await screen.findByRole("dialog")).querySelector("img")!;
  return { file, picture };
}

async function chooseAndUpload(container: HTMLElement) {
  const { file, picture } = await choose(container);
  fireEvent.load(picture);
  fireEvent.click(screen.getByRole("button", { name: "Upload" }));
  return file;
}

function askToRemove() {
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  return screen.getByRole("alertdialog");
}

beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(requestProfilePictureUpload).mockResolvedValue({
    kind: "worked",
    data: {
      __typename: "RequestUploadResponse",
      uploadUrl: "https://s3.example.com/put",
      resourceId: "new",
      uploadHeaders: [],
    },
  });
  vi.mocked(uploadToS3).mockResolvedValue({ success: true });
  vi.mocked(confirmUpload).mockResolvedValue({
    kind: "worked",
    data: { __typename: "ConfirmUploadResponse" },
  });
  vi.mocked(deleteResource).mockResolvedValue({
    kind: "worked",
    data: { __typename: "DeleteResourceResponse" },
  });
});

describe("a new profile photo", () => {
  it("shows the new photo when the page brings it", async () => {
    const { container, rerender } = renderWithMessages(avatar(image("old")));

    await chooseAndUpload(container);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Upload photo" })).toHaveFocus());
    expect(requestProfilePictureUpload).toHaveBeenCalledExactlyOnceWith("alice", {
      filename: "new.png",
      mimeType: "image/png",
      size: 4,
    });
    expect(confirmUpload).toHaveBeenCalledExactlyOnceWith("alice", "new");
    expect(deleteResource).not.toHaveBeenCalled();
    expect(toast.add).not.toHaveBeenCalled();

    rerender(avatar(image("new")));

    expect(shownPicture()).toBe("https://s3.example.com/new.png");
  });

  it("refuses a damaged picture at once and keeps the photo from before", async () => {
    const { container } = renderWithMessages(avatar(image("old")));

    const { picture } = await choose(container);
    fireEvent.error(picture);

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "This file can't be used. Choose another one.",
      type: "error",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Upload photo" })).toHaveFocus());
    expect(requestProfilePictureUpload).not.toHaveBeenCalled();
    expect(shownPicture()).toBe("https://s3.example.com/old.png");
  });

  it("keeps the chosen picture after a press outside, and drops it by Cancel", async () => {
    const { container } = renderWithMessages(avatar(image("old")));
    const { picture } = await choose(container);

    pressOutsideDialog();
    expect(screen.getByRole("dialog")).toContainElement(picture);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("sends nothing before the preview shows the picture", async () => {
    const { container } = renderWithMessages(avatar(image("old")));

    await choose(container);
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));

    expect(requestProfilePictureUpload).not.toHaveBeenCalled();
  });

  it.each<{ name: string; answer: Confirmed; title: string }>([
    { name: "a failure", answer: { kind: "failed" }, title: FAILED },
    {
      name: "a file that can't be used",
      answer: { kind: "refused", error: { __typename: "InputError", reference: "reference-1" } },
      title: "This file can't be used. Choose another one.",
    },
  ])("keeps the preview after $name", async ({ answer, title }) => {
    vi.mocked(confirmUpload).mockResolvedValue(answer);
    const { container } = renderWithMessages(avatar(image("old")));

    const file = await chooseAndUpload(container);

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title, type: "error" }),
    );
    const upload = await screen.findByRole("button", { name: "Upload" });
    await waitFor(() => expect(upload).toBeEnabled());
    expect(screen.getByRole("dialog").querySelector("img")).toHaveAttribute("src", "blob:preview");

    fireEvent.click(upload);

    await waitFor(() => expect(confirmUpload).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(toast.add).toHaveBeenCalledTimes(2));
    expect(vi.mocked(uploadToS3).mock.lastCall?.[0]).toBe(file);
  });

  it("the preview cannot be closed while the photo is sent", async () => {
    const answer = Promise.withResolvers<Confirmed>();
    onTestFinished(() => answer.resolve({ kind: "failed" }));
    vi.mocked(confirmUpload).mockReturnValue(answer.promise);
    const { container } = renderWithMessages(avatar(image("old")));

    await chooseAndUpload(container);

    const preview = screen.getByRole("dialog");
    const upload = screen.getByRole("button", { name: "Upload" });
    expect(upload).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(preview, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(upload);
    expect(preview).toBeInTheDocument();
    expect(requestProfilePictureUpload).toHaveBeenCalledOnce();

    await act(async () => answer.resolve({ kind: "failed" }));
    fireEvent.keyDown(preview, { key: "Escape" });

    await waitFor(() => expect(preview).not.toBeInTheDocument());
  });
});

describe("removing the profile photo", () => {
  it("removes the photo the page shows now and closes the question", async () => {
    const { rerender } = renderWithMessages(avatar(image("old")));
    rerender(avatar(image("new")));

    askToRemove();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteResource).toHaveBeenCalledExactlyOnceWith("alice", "new");
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the question open while the photo is removed and after a failure", async () => {
    const answer = Promise.withResolvers<Deleted>();
    onTestFinished(() => answer.resolve({ kind: "failed" }));
    vi.mocked(deleteResource).mockReturnValue(answer.promise);
    renderWithMessages(avatar(image("old")));

    const question = askToRemove();
    const remove = screen.getByRole("button", { name: "Remove" });
    fireEvent.click(remove);

    expect(remove).toHaveAttribute("aria-disabled", "true");
    fireEvent.keyDown(question, { key: "Escape" });
    fireEvent.click(remove);
    expect(question).toHaveAttribute("data-open");
    expect(deleteResource).toHaveBeenCalledExactlyOnceWith("alice", "old");

    await act(async () => answer.resolve({ kind: "failed" }));

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: FAILED, type: "error" });
    expect(question).toHaveAttribute("data-open");
    expect(shownPicture()).toBe("https://s3.example.com/old.png");

    fireEvent.keyDown(question, { key: "Escape" });

    await waitFor(() => expect(question).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove photo" })).toHaveFocus());
  });

  it("closes the question for good when the photo is gone", async () => {
    const { rerender } = renderWithMessages(avatar(image("old")));
    askToRemove();

    rerender(avatar(null));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: "Upload photo" })).toHaveFocus());
    expect(shownPicture()).toBeNull();

    rerender(avatar(image("another")));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
