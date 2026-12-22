import { expect, it } from "vitest";
import { normalizeGameMedia, normalizeGameMediaEdges } from "@/lib/game-media";
import {
  mockImageMedia,
  mockLivestreamMedia,
  mockVideoMedia,
} from "../../tests/fixtures/mock-data/game-media";

it.each([
  ["a video", mockVideoMedia({ videoEmbedUrl: "https://embed" }), "videoEmbedUrl"],
  ["a livestream", mockLivestreamMedia({ livestreamEmbedUrl: "https://embed" }), "livestreamEmbedUrl"],
])("gives %s its embed address under one name", (_what, media, alias) => {
  const normalized = normalizeGameMedia(media);

  expect(normalized).toMatchObject({ id: media.id, embedUrl: "https://embed" });
  expect(normalized).not.toHaveProperty(alias);
});

it("keeps the cursor and leaves an image as it is", () => {
  const image = mockImageMedia();

  expect(normalizeGameMediaEdges([{ cursor: "c1", node: image }])).toEqual([
    { cursor: "c1", node: image },
  ]);
});
