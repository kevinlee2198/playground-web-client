import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Profiler } from "react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("@/features/game-page/media/media-actions", () => ({
  resolveUrl: vi.fn(),
  addGameMediaLink: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { addGameMediaLink, resolveUrl } from "@/features/game-page/media/media-actions";
import { AddLinkDialog } from "@/features/game-page/media/add-link-dialog";
import type { LinkPreviewFragment } from "@/features/game-page/media/add-link-dialog.generated";
import { toast } from "@/components/ui/toast";
import type { MediaSource, MediaType } from "@/graphql/enums.generated";
import messages from "../../../../messages/en.json";
import { pressOutsideDialog } from "../../../helpers/press-outside";
import { renderWithMessages } from "../../../helpers/render-with-messages";

type Resolved = Awaited<ReturnType<typeof resolveUrl>>;
type Added = Awaited<ReturnType<typeof addGameMediaLink>>;

const LINK = "https://youtu.be/abc123";
const RESOLVED_LINK = "https://youtube.com/watch?v=abc123";
const NOT_OPENED = "We couldn't open this link. Check it and try again.";
const TOO_MANY = "That's too many in a short time. Try again later.";

const inputError = {
  kind: "refused",
  error: { __typename: "InputError", reference: "reference-1" },
} as const;
const tooMany = {
  kind: "refused",
  error: { __typename: "RateLimitedError", reference: "reference-1" },
} as const;
const added: Added = { kind: "worked", data: { __typename: "AddGameMediaLinkResponse" } };

const onOpenChange = vi.fn();

function resolved(overrides: Partial<LinkPreviewFragment> = {}): Resolved {
  return {
    kind: "worked",
    data: {
      __typename: "ResolveUrlResponse",
      type: "VIDEO",
      source: "YOUTUBE",
      resolvedUrl: RESOLVED_LINK,
      title: "Sample Video Title",
      description: "A sample description",
      thumbnailUrl: "https://img.youtube.com/vi/abc123/hqdefault.jpg",
      ...overrides,
    },
  };
}

function dialog(open = true) {
  return (
    <AddLinkDialog
      gameId="42"
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={() => null}
    />
  );
}

function linkField() {
  return screen.getByLabelText("URL");
}

function pressPreview() {
  fireEvent.change(linkField(), { target: { value: LINK } });
  fireEvent.click(screen.getByRole("button", { name: "Preview" }));
}

async function pressAdd() {
  const addButton = screen.getByRole("button", { name: "Add" });
  await waitFor(() => expect(addButton).toBeEnabled());
  fireEvent.click(addButton);
}

async function previewThenAdd() {
  pressPreview();
  await screen.findByText("Sample Video Title");
  await pressAdd();
}

describe("AddLinkDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveUrl).mockResolvedValue(resolved());
    vi.mocked(addGameMediaLink).mockResolvedValue(added);
  });

  it("does not render dialog content when closed", () => {
    renderWithMessages(dialog(false));

    expect(screen.queryByLabelText("URL")).not.toBeInTheDocument();
  });

  it("shows Zod validation error for invalid URL after blur", async () => {
    renderWithMessages(dialog());

    fireEvent.change(linkField(), { target: { value: "not-a-url" } });
    fireEvent.blur(linkField());

    expect(await screen.findByRole("alert")).toHaveTextContent("Please enter a valid URL");
  });

  it("checks the link for the page's person and shows its preview", async () => {
    renderWithMessages(dialog());

    pressPreview();

    expect(await screen.findByText("Sample Video Title")).toBeInTheDocument();
    expect(resolveUrl).toHaveBeenCalledExactlyOnceWith("alice", LINK, "42");
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.getByText("Video")).toBeInTheDocument();
  });

  it("shows no badge in the preview for a source and a type it does not know", async () => {
    vi.mocked(resolveUrl).mockResolvedValue(
      resolved({ source: "RUMBLE" as MediaSource, type: "HOLOGRAM" as MediaType }),
    );
    renderWithMessages(dialog());

    pressPreview();

    expect(await screen.findByText("Sample Video Title")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="badge"]')).toBeNull();
  });

  it("a link that cannot be opened keeps the text and says so", async () => {
    vi.mocked(resolveUrl).mockResolvedValue(inputError);
    renderWithMessages(dialog());

    pressPreview();

    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_OPENED);
    expect(linkField()).toHaveValue(LINK);
    expect(linkField()).toBeInvalid();
    expect(linkField()).toHaveAccessibleDescription(NOT_OPENED);
    expect(linkField()).toHaveFocus();
    expect(toast.add).not.toHaveBeenCalled();

    fireEvent.change(linkField(), { target: { value: `${LINK}4` } });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says at the field that a link can no longer be opened when it is added", async () => {
    vi.mocked(addGameMediaLink).mockResolvedValue(inputError);
    renderWithMessages(dialog());

    await previewThenAdd();

    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_OPENED);
    expect(linkField()).toHaveValue(LINK);
    expect(linkField()).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("too many keeps the text", async () => {
    vi.mocked(resolveUrl).mockResolvedValue(tooMany);
    renderWithMessages(dialog());

    pressPreview();

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: TOO_MANY, type: "error" }),
    );
    expect(linkField()).toHaveValue(LINK);
    expect(await screen.findByRole("button", { name: "Preview" })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("closes when the link was added, without a message", async () => {
    renderWithMessages(dialog());

    await previewThenAdd();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
    expect(addGameMediaLink).toHaveBeenCalledExactlyOnceWith("alice", RESOLVED_LINK, "42");
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("the add-link dialog cannot be closed while it is sent", async () => {
    const answer = Promise.withResolvers<Added>();
    onTestFinished(() => answer.resolve({ kind: "failed" }));
    vi.mocked(addGameMediaLink).mockReturnValue(answer.promise);
    renderWithMessages(dialog());

    await previewThenAdd();

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(linkField(), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => answer.resolve({ kind: "failed" }));

    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.keyDown(linkField(), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalled();
  });

  it("stays open after a press outside, and closes by Cancel", () => {
    renderWithMessages(dialog());

    pressOutsideDialog();
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("drops the preview of the link before while another one is checked", async () => {
    renderWithMessages(dialog());
    pressPreview();
    await screen.findByText("Sample Video Title");
    vi.mocked(resolveUrl).mockResolvedValue(inputError);

    fireEvent.click(screen.getByRole("button", { name: "Preview" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(NOT_OPENED);
    expect(screen.queryByText("Sample Video Title")).not.toBeInTheDocument();
  });

  it("never says it is adding a link while it only fetches the preview", async () => {
    const answer = Promise.withResolvers<Resolved>();
    onTestFinished(() => answer.resolve({ kind: "failed" }));
    vi.mocked(resolveUrl).mockReturnValue(answer.promise);
    const sayingAdding: boolean[] = [];
    renderWithMessages(
      <Profiler
        id="add-link"
        onRender={() =>
          sayingAdding.push(document.body.textContent?.includes("Adding…") ?? false)
        }
      >
        {dialog()}
      </Profiler>,
    );
    pressPreview();
    await waitFor(() => expect(resolveUrl).toHaveBeenCalled());

    await act(async () => answer.resolve(resolved()));

    expect(screen.getByText("Sample Video Title")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();
    expect(sayingAdding).not.toContain(true);
  });

  it("names the picture of a link without a title from the messages", async () => {
    vi.mocked(resolveUrl).mockResolvedValue(resolved({ title: null }));
    const texts = structuredClone(messages);
    Object.assign(texts.media.addLinkDialog, { previewImage: "[link picture]" });
    renderWithMessages(dialog(), texts);

    pressPreview();

    expect(await screen.findByRole("img", { name: "[link picture]" })).toBeInTheDocument();
  });

  it("keeps the URL and the preview until the dialog has closed", async () => {
    const { rerender } = renderWithMessages(dialog());
    await previewThenAdd();
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    expect(linkField()).toHaveValue(LINK);
    expect(screen.getByText("Sample Video Title")).toBeInTheDocument();

    rerender(dialog(false));
    await waitFor(() => expect(screen.queryByLabelText("URL")).not.toBeInTheDocument());
    rerender(dialog());

    expect(screen.queryByText("Sample Video Title")).not.toBeInTheDocument();
    expect(linkField()).toHaveValue("");
  });
});
