import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { GameMediaItem } from "@/features/game-page/media/game-media-item";
import { GameVisibility, type MediaSource } from "@/graphql/enums.generated";
import type {
  GameMedia_ImageMedia_Fragment,
  GameMedia_LinkMedia_Fragment,
  GameMedia_VideoMedia_Fragment,
} from "@/features/game-page/media/game-media.generated";
import messages from "../../../../messages/en.json";

function createImageMedia(overrides: Partial<GameMedia_ImageMedia_Fragment> = {}): GameMedia_ImageMedia_Fragment {
  return {
    __typename: "ImageMedia",
    id: "img-1",
    source: "UPLOAD",
    url: "https://s3.example.com/photo.jpg",
    thumbnailUrl: "https://s3.example.com/thumb.jpg",
    title: "Game photo",
    addedBy: { id: "1" },
    ...overrides,
  };
}

function createUploadVideoMedia(overrides: Partial<GameMedia_VideoMedia_Fragment> = {}): GameMedia_VideoMedia_Fragment {
  return {
    __typename: "VideoMedia",
    id: "vid-1",
    source: "UPLOAD",
    url: "https://s3.example.com/video.mp4",
    thumbnailUrl: null,
    title: "Game video",
    embedUrl: null,
    addedBy: { id: "1" },
    ...overrides,
  };
}

function createEmbeddableVideoMedia(overrides: Partial<GameMedia_VideoMedia_Fragment> = {}): GameMedia_VideoMedia_Fragment {
  return {
    __typename: "VideoMedia",
    id: "vid-2",
    source: "YOUTUBE",
    url: "https://www.youtube.com/watch?v=abc123",
    thumbnailUrl: "https://img.youtube.com/vi/abc123/hqdefault.jpg",
    title: "YouTube video",
    embedUrl: "https://www.youtube-nocookie.com/embed/abc123",
    addedBy: { id: "1" },
    ...overrides,
  };
}

function createNonEmbeddableVideoMedia(overrides: Partial<GameMedia_VideoMedia_Fragment> = {}): GameMedia_VideoMedia_Fragment {
  return {
    __typename: "VideoMedia",
    id: "vid-3",
    source: "HUDL",
    url: "https://www.hudl.com/video/3/12345/abc123",
    thumbnailUrl: "https://www.hudl.com/thumb.jpg",
    title: "Hudl video",
    embedUrl: "https://www.hudl.com/embed/video/3/12345/abc123",
    addedBy: { id: "1" },
    ...overrides,
  };
}

function createLinkMedia(overrides: Partial<GameMedia_LinkMedia_Fragment> = {}): GameMedia_LinkMedia_Fragment {
  return {
    __typename: "LinkMedia",
    id: "link-1",
    source: "CUSTOM_URL",
    url: "https://example.com/article",
    thumbnailUrl: "https://example.com/og-image.jpg",
    title: "Interesting article",
    addedBy: { id: "1" },
    ...overrides,
  };
}

interface RenderProps {
  media: Parameters<typeof GameMediaItem>[0]["media"];
  canDelete?: boolean;
  gameVisibility?: GameVisibility;
  onDelete?: (mediaId: string, opener: HTMLButtonElement) => void;
  onReport?: () => void;
}

function renderItem({
  media,
  canDelete = false,
  gameVisibility = GameVisibility.PUBLIC,
  onDelete = vi.fn(),
  onReport,
}: RenderProps) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <GameMediaItem
        media={media}
        canDelete={canDelete}
        gameVisibility={gameVisibility}
        onDelete={onDelete}
        onReport={onReport}
      />
    </NextIntlClientProvider>,
  );
}

describe("GameMediaItem", () => {
  describe("ImageMedia branch", () => {
    it("renders the thumbnail image", () => {
      renderItem({ media: createImageMedia() });

      const img = screen.getByRole("img", { name: "Game photo" });
      expect(img).toBeInTheDocument();
      expect(img).toHaveAttribute("src", "https://s3.example.com/thumb.jpg");
    });

    it("falls back to url when thumbnailUrl is null", () => {
      const media = createImageMedia({ thumbnailUrl: null });
      renderItem({ media });

      const img = screen.getByRole("img");
      expect(img).toHaveAttribute("src", "https://s3.example.com/photo.jpg");
    });

    it("wraps the image in a link that opens in a new tab", () => {
      renderItem({ media: createImageMedia() });

      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "https://s3.example.com/photo.jpg");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });
  });

  describe("VideoMedia with source UPLOAD (no embedUrl)", () => {
    it("shows a play button before interaction", () => {
      renderItem({ media: createUploadVideoMedia() });

      expect(screen.getByRole("button", { name: /play game video/i })).toBeInTheDocument();
    });

    it("renders Film icon placeholder when thumbnailUrl is null", () => {
      const { container } = renderItem({ media: createUploadVideoMedia({ thumbnailUrl: null }) });

      const svgs = container.querySelectorAll("svg");
      expect(svgs.length).toBeGreaterThanOrEqual(2);
    });

    it("renders thumbnail image when thumbnailUrl is provided", () => {
      const media = createUploadVideoMedia({ thumbnailUrl: "https://s3.example.com/vthumb.jpg" });
      renderItem({ media });

      const img = screen.getByRole("img", { name: "Game video" });
      expect(img).toHaveAttribute("src", "https://s3.example.com/vthumb.jpg");
    });

    it("shows native video element after clicking play", () => {
      renderItem({ media: createUploadVideoMedia() });

      const playButton = screen.getByRole("button", { name: /play/i });
      fireEvent.click(playButton);

      expect(document.querySelector("video")).toBeInTheDocument();
      expect(document.querySelector("video")).toHaveAttribute(
        "src",
        "https://s3.example.com/video.mp4",
      );
    });

    it("hides the play button after clicking play", () => {
      renderItem({ media: createUploadVideoMedia() });

      const playButton = screen.getByRole("button", { name: /play/i });
      fireEvent.click(playButton);

      expect(screen.queryByRole("button", { name: /play/i })).not.toBeInTheDocument();
    });
  });

  describe("VideoMedia with embeddable embedUrl (youtube-nocookie.com)", () => {
    it("shows a play button before interaction", () => {
      renderItem({ media: createEmbeddableVideoMedia() });

      expect(screen.getByRole("button", { name: /play/i })).toBeInTheDocument();
    });

    it("renders EmbedPlayer iframe after clicking play twice", () => {
      renderItem({ media: createEmbeddableVideoMedia() });

      const outerPlay = screen.getByRole("button", { name: /play/i });
      fireEvent.click(outerPlay);

      const embedPlay = screen.getByRole("button", { name: /play/i });
      fireEvent.click(embedPlay);

      const iframe = document.querySelector("iframe");
      expect(iframe).toBeInTheDocument();
      expect(iframe).toHaveAttribute(
        "src",
        "https://www.youtube-nocookie.com/embed/abc123",
      );
    });

    it("does NOT render a native video element", () => {
      renderItem({ media: createEmbeddableVideoMedia() });

      fireEvent.click(screen.getByRole("button", { name: /play/i }));

      expect(document.querySelector("video")).not.toBeInTheDocument();
    });
  });

  describe("VideoMedia with non-embeddable embedUrl (hudl.com)", () => {
    it("renders a link card — NOT a play button", () => {
      renderItem({ media: createNonEmbeddableVideoMedia() });

      expect(screen.queryByRole("button", { name: /play/i })).not.toBeInTheDocument();
    });

    it("renders a link that opens in a new tab to the original URL", () => {
      renderItem({ media: createNonEmbeddableVideoMedia() });

      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "https://www.hudl.com/video/3/12345/abc123");
      expect(link).toHaveAttribute("target", "_blank");
    });

    it("renders the thumbnail image inside the link card", () => {
      renderItem({ media: createNonEmbeddableVideoMedia() });

      const img = screen.getByRole("img", { name: "Hudl video" });
      expect(img).toHaveAttribute("src", "https://www.hudl.com/thumb.jpg");
    });

    it("renders icon + text fallback when thumbnailUrl is null", () => {
      const media = createNonEmbeddableVideoMedia({ thumbnailUrl: null });
      renderItem({ media });

      expect(screen.getByText("Hudl video")).toBeInTheDocument();
    });

    it("does NOT render an iframe", () => {
      renderItem({ media: createNonEmbeddableVideoMedia() });

      expect(document.querySelector("iframe")).not.toBeInTheDocument();
    });
  });

  describe("LinkMedia branch", () => {
    it("renders a link that opens in a new tab", () => {
      renderItem({ media: createLinkMedia() });

      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "https://example.com/article");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("renders the thumbnail image when thumbnailUrl is provided", () => {
      renderItem({ media: createLinkMedia() });

      const img = screen.getByRole("img", { name: "Interesting article" });
      expect(img).toHaveAttribute("src", "https://example.com/og-image.jpg");
    });

    it("renders link icon and title text when thumbnailUrl is null", () => {
      const media = createLinkMedia({ thumbnailUrl: null });
      renderItem({ media });

      expect(screen.queryByRole("img")).not.toBeInTheDocument();
      expect(screen.getByText("Interesting article")).toBeInTheDocument();
    });

    it("renders URL text when both thumbnailUrl and title are null", () => {
      const media = createLinkMedia({ thumbnailUrl: null, title: null });
      renderItem({ media });

      expect(screen.getByText("https://example.com/article")).toBeInTheDocument();
    });
  });

  describe("Delete button visibility", () => {
    it("shows delete button when canDelete is true for ImageMedia", () => {
      renderItem({ media: createImageMedia(), canDelete: true });

      expect(screen.getByRole("button", { name: /delete media/i })).toBeInTheDocument();
    });

    it("hides delete button when canDelete is false for ImageMedia", () => {
      renderItem({ media: createImageMedia(), canDelete: false });

      expect(screen.queryByRole("button", { name: /delete media/i })).not.toBeInTheDocument();
    });

    it("shows delete button when canDelete is true for VideoMedia (upload)", () => {
      renderItem({ media: createUploadVideoMedia(), canDelete: true });

      expect(screen.getByRole("button", { name: /delete media/i })).toBeInTheDocument();
    });

    it("hides delete button when canDelete is false for VideoMedia (upload)", () => {
      renderItem({ media: createUploadVideoMedia(), canDelete: false });

      expect(screen.queryByRole("button", { name: /delete media/i })).not.toBeInTheDocument();
    });

    it("shows delete button when canDelete is true for non-embeddable VideoMedia (link card)", () => {
      renderItem({ media: createNonEmbeddableVideoMedia(), canDelete: true });

      expect(screen.getByRole("button", { name: /delete media/i })).toBeInTheDocument();
    });

    it("hides delete button when canDelete is false for non-embeddable VideoMedia (link card)", () => {
      renderItem({ media: createNonEmbeddableVideoMedia(), canDelete: false });

      expect(screen.queryByRole("button", { name: /delete media/i })).not.toBeInTheDocument();
    });

    it("shows delete button when canDelete is true for LinkMedia", () => {
      renderItem({ media: createLinkMedia(), canDelete: true });

      expect(screen.getByRole("button", { name: /delete media/i })).toBeInTheDocument();
    });

    it("hides delete button when canDelete is false for LinkMedia", () => {
      renderItem({ media: createLinkMedia(), canDelete: false });

      expect(screen.queryByRole("button", { name: /delete media/i })).not.toBeInTheDocument();
    });

    it("hides delete button for VideoMedia while playing", () => {
      renderItem({ media: createUploadVideoMedia(), canDelete: true });

      fireEvent.click(screen.getByRole("button", { name: /play/i }));

      expect(screen.queryByRole("button", { name: /delete media/i })).not.toBeInTheDocument();
    });

    it("calls onDelete with the correct media id when delete button is clicked", () => {
      const onDelete = vi.fn();
      renderItem({ media: createImageMedia({ id: "img-42" }), canDelete: true, onDelete });

      fireEvent.click(screen.getByRole("button", { name: /delete media/i }));

      expect(onDelete).toHaveBeenCalledWith("img-42", screen.getByRole("button"));
    });

    it("calls onDelete with the correct id for LinkMedia", () => {
      const onDelete = vi.fn();
      renderItem({ media: createLinkMedia({ id: "link-99" }), canDelete: true, onDelete });

      fireEvent.click(screen.getByRole("button", { name: /delete media/i }));

      expect(onDelete).toHaveBeenCalledWith("link-99", screen.getByRole("button"));
    });
  });

  it.each([
    ["Report this picture", createImageMedia()],
    ["Report this video", createUploadVideoMedia()],
    ["Report this video", createNonEmbeddableVideoMedia()],
    ["Report this link", createLinkMedia()],
  ])("has a button %s where it may be reported", (name, media) => {
    const onReport = vi.fn();
    const { rerender } = renderItem({ media, onReport });

    fireEvent.click(screen.getByRole("button", { name }));
    expect(onReport).toHaveBeenCalledOnce();

    rerender(<></>);
    renderItem({ media });
    expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  describe("media source", () => {
    it("calls an untitled upload a video", () => {
      renderItem({ media: createUploadVideoMedia({ title: null }) });

      expect(screen.getByRole("button", { name: "Play video" })).toBeInTheDocument();
    });

    it("names the site of an untitled video", () => {
      renderItem({ media: createEmbeddableVideoMedia({ title: null }) });

      expect(screen.getByRole("button", { name: "Play YouTube video" })).toBeInTheDocument();
    });

    it.each([
      ["HUDL", "Open in Hudl"],
      ["RUMBLE", "Open on another site"],
    ])("links to %s with the text %s, with and without a thumbnail", (source, text) => {
      for (const thumbnailUrl of ["https://www.hudl.com/thumb.jpg", null]) {
        const { unmount } = renderItem({
          media: createNonEmbeddableVideoMedia({ source: source as MediaSource, thumbnailUrl }),
        });

        expect(screen.getByText(text)).toBeInTheDocument();
        unmount();
      }
    });
  });
});
