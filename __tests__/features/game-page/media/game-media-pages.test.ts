import { describe, expect, it } from "vitest";
import { followPage, type MediaPages } from "@/features/game-page/media/game-media-pages";

function pages(ids: string[], endCursor: string | null, title = "old"): MediaPages {
  return {
    edges: ids.map((id) => ({
      cursor: id,
      node: {
        __typename: "ImageMedia",
        id,
        source: "UPLOAD",
        url: `https://s3.example.com/${id}.jpg`,
        thumbnailUrl: null,
        title,
        addedBy: { id: "7" },
      },
    })),
    pageInfo: { hasNextPage: endCursor !== null, endCursor },
  };
}

function idsOf({ edges }: MediaPages) {
  return edges.map(({ node }) => node.id);
}

describe("followPage", () => {
  it("takes the page when nothing was loaded later", () => {
    const shown = pages(["c", "b"], null);
    const page = pages(["d", "c", "b"], "b", "new");

    expect(followPage(shown, page)).toEqual(page);
  });

  it("puts a new entry on top and keeps the pages loaded later, with their end", () => {
    const shown = pages(["f", "e", "d", "c", "b"], "b");
    const page = pages(["g", "f", "e"], "e", "new");

    const followed = followPage(shown, page);

    expect(idsOf(followed)).toEqual(["g", "f", "e", "d", "c", "b"]);
    expect(followed.edges.slice(0, 3)).toEqual(page.edges);
    expect(followed.pageInfo).toEqual(shown.pageInfo);
  });

  it("drops an entry that was removed from the first page", () => {
    const shown = pages(["f", "e", "d", "c", "b"], "b");
    const page = pages(["f", "d", "c"], "c");

    const followed = followPage(shown, page);

    expect(idsOf(followed)).toEqual(["f", "d", "c", "b"]);
    expect(followed.pageInfo).toEqual(shown.pageInfo);
  });

  it("takes a page that no longer meets the shown entries", () => {
    const page = pages(["z", "y", "x"], "x");

    expect(followPage(pages(["c", "b", "a"], "a"), page)).toEqual(page);
  });

  it("takes a page without a next page, although entries were loaded later", () => {
    const page = pages(["c", "b"], null);

    expect(followPage(pages(["c", "b", "a"], null), page)).toEqual(page);
  });
});
