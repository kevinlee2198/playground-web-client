import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import {
  AddGameMediaLinkDocument,
  MoreGameMediaDocument,
  ResolveUrlDocument,
} from "@/app/[locale]/game/game-media.generated";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerGamePage, answerVisitedGamePage } from "../fixtures/game-answers";
import { answer, answerGraphQL } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { mockGameViewerCan } from "../fixtures/mock-data/games";
import { buildConnection } from "../fixtures/mock-data/connection";
import { PNG_1X1_BASE64, mockRequestUploadResponse } from "../fixtures/mock-data/chat";
import {
  mockImageMedia,
  mockVideoMedia,
  mockLinkMedia,
  mockLinkPreview,
} from "../fixtures/mock-data/game-media";

function answerGameWithMedia(next: NextFixture, ...media: GameMediaFragment[]) {
  answerGamePage(next, { gameStatus: "IN_PROGRESS", media: buildConnection(media) });
}

const LINK = "https://www.youtube.com/watch?v=abc123";

function answerPreview(next: NextFixture) {
  next.onFetch(
    answer(ResolveUrlDocument, ({ input }) => {
      expect(input).toEqual({ gameId: "game-1", url: LINK });
      return {
        data: { resolveUrl: { __typename: "ResolveUrlResponse" as const, ...mockLinkPreview() } },
      };
    }),
  );
}

function holdRequestUploadUntil(gate: Promise<void>) {
  return answerGraphQL(async ({ query }) => {
    if (/\brequestUpload\s*[({]/.test(query)) await gate;
  });
}

test.describe("Game Media Gallery", () => {
  test("renders uploaded image in gallery", async ({
    authenticatedPage,
    next,
  }) => {
    answerGameWithMedia(next, mockImageMedia({ title: "My Photo" }));
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByAltText("My Photo"),
    ).toBeVisible();
  });

  test("renders video embed thumbnail in gallery", async ({
    authenticatedPage,
    next,
  }) => {
    answerGameWithMedia(next, mockVideoMedia());
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByAltText("Game Highlights"),
    ).toBeVisible();
  });

  test("renders link card in gallery", async ({
    authenticatedPage,
    next,
  }) => {
    answerGameWithMedia(next, mockLinkMedia({ title: "Game Recap Article", thumbnailUrl: null }));
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("Game Recap Article").first(),
    ).toBeVisible();
  });

  test("renders mixed media types", async ({
    authenticatedPage,
    next,
  }) => {
    answerGameWithMedia(
      next,
      mockImageMedia({ id: "img-1", title: "Photo 1" }),
      mockVideoMedia({ id: "vid-1", title: "Video 1" }),
      mockLinkMedia({
        id: "link-1",
        title: "Article 1",
        thumbnailUrl: null,
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(authenticatedPage.getByAltText("Photo 1")).toBeVisible();
    await expect(authenticatedPage.getByAltText("Video 1")).toBeVisible();
    await expect(
      authenticatedPage.getByText("Article 1").first(),
    ).toBeVisible();
  });

  test("shows empty state with upload prompt when no media", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "IN_PROGRESS",
      viewerGameRole: "OWNER",
    });
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText(/no media yet/i),
    ).toBeVisible();
  });

  test("a retry that loads more photos leaves the keyboard at the last one that was there", async ({
    authenticatedPage,
    next,
  }) => {
    const photos = Array.from({ length: 12 }, (_, index) =>
      mockImageMedia({ id: `photo-${index + 1}`, title: `Photo ${index + 1}` }),
    );
    answerGamePage(next, {
      gameStatus: "IN_PROGRESS",
      media: {
        ...buildConnection(photos),
        pageInfo: { hasNextPage: true, endCursor: "cursor-photo-12" },
      },
    });
    let requests = 0;
    next.onFetch(
      answer(MoreGameMediaDocument, ({ after }) => {
        expect(after).toBe("cursor-photo-12");
        requests += 1;
        return requests === 1
          ? new Response(null, { status: 500 })
          : {
              data: {
                game: {
                  media: buildConnection([mockImageMedia({ id: "photo-13", title: "Photo 13" })]),
                },
              },
            };
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    const heading = authenticatedPage.getByRole("heading", { name: "Photos & Videos" });
    const retry = authenticatedPage.getByRole("button", { name: "Try again" });
    await authenticatedPage.getByRole("button", { name: "Load More" }).click();
    await retry.scrollIntoViewIfNeeded();
    await expect(heading).not.toBeInViewport();

    await retry.press("Enter");

    await expect(authenticatedPage.getByAltText("Photo 13")).toBeAttached();
    await expect(retry).toHaveCount(0);
    const lastLoadedBefore = authenticatedPage.locator("#game-media-photo-12");
    await expect(lastLoadedBefore).toBeFocused();
    await expect(lastLoadedBefore).toBeInViewport();
    await expect(heading).not.toBeInViewport();
  });
});

test.describe("Add Link Dialog", () => {
  test("opens dialog and shows URL input", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, {
      gameStatus: "IN_PROGRESS",
      viewerGameRole: "OWNER",
    });
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    await expect(
      authenticatedPage.getByLabel(/url/i),
    ).toBeVisible();
  });

  test("resolves URL and shows preview", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, { gameStatus: "IN_PROGRESS", viewerGameRole: "OWNER" });
    answerPreview(next);
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    const urlInput = authenticatedPage.getByLabel(/url/i);
    await expect(urlInput).toBeVisible();
    await urlInput.fill(LINK);
    await authenticatedPage.getByRole("button", { name: /preview/i }).click();
    await expect(
      authenticatedPage.getByText("Test Video Title").first(),
    ).toBeVisible({ timeout: 10000 });
  });

  test("confirms link and adds media to gallery", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, { gameStatus: "IN_PROGRESS", viewerGameRole: "OWNER" });
    answerPreview(next);
    next.onFetch(
      answer(AddGameMediaLinkDocument, ({ input }) => {
        expect(input).toEqual({ gameId: "game-1", url: LINK });
        return {
          data: {
            addGameMediaLink: {
              __typename: "AddGameMediaLinkResponse" as const,
              gameMedia: mockVideoMedia({ title: "Added Video" }),
            },
          },
        };
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    const urlInput = authenticatedPage.getByLabel(/url/i);
    await expect(urlInput).toBeVisible();
    await urlInput.fill(LINK);
    await authenticatedPage.getByRole("button", { name: /preview/i }).click();
    const previewTitle = authenticatedPage.getByText("Test Video Title").first();
    await expect(previewTitle).toBeVisible({ timeout: 10000 });
    await authenticatedPage.getByRole("button", { name: /^add$/i }).click();
    await expect(
      authenticatedPage.getByText(/link added/i).first(),
    ).toBeVisible({ timeout: 10000 });
    await expect(authenticatedPage.getByAltText("Added Video")).toBeVisible();
  });

  test("shows duplicate error when URL already exists", async ({
    authenticatedPage,
    next,
  }) => {
    answerGamePage(next, { gameStatus: "IN_PROGRESS", viewerGameRole: "OWNER" });
    next.onFetch(
      answer(ResolveUrlDocument, () => ({
        data: {
          resolveUrl: {
            __typename: "DuplicateMediaError" as const,
            message: "This link already exists",
            existingGameMediaId: "existing-1",
          },
        },
      })),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    const urlInput = authenticatedPage.getByLabel(/url/i);
    await expect(urlInput).toBeVisible();
    await urlInput.fill(LINK);
    await authenticatedPage.getByRole("button", { name: /preview/i }).click();
    await expect(
      authenticatedPage.getByText(/already been added/i).first(),
    ).toBeVisible({ timeout: 10000 });
  });
});

test.describe("Public Game (Unauthenticated)", () => {
  function answerVisitedGameWithPhoto(next: NextFixture) {
    answerVisitedGamePage(next, {
      gameStatus: "IN_PROGRESS",
      viewerGameRole: null,
      viewerCan: mockGameViewerCan(),
      media: buildConnection([mockImageMedia({ title: "My Photo" })]),
    });
  }

  test("unauthenticated user can view public game media", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerVisitedGameWithPhoto(next);
    await unauthenticatedPage.goto("/en/game/game-1");
    await expect(unauthenticatedPage.getByAltText("My Photo")).toBeVisible();
  });

  test("unauthenticated user sees the media but no upload or add link buttons", async ({
    unauthenticatedPage,
    next,
  }) => {
    answerVisitedGameWithPhoto(next);
    await unauthenticatedPage.goto("/en/game/game-1");
    await expect(unauthenticatedPage.getByAltText("My Photo")).toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: /add link/i }),
    ).toHaveCount(0);
    await expect(
      unauthenticatedPage.getByRole("button", { name: /upload/i }),
    ).toHaveCount(0);
  });
});

async function choosePhoto(page: Page) {
  await expect(async () => {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser", { timeout: 1000 }),
      page.getByRole("button", { name: "Upload media" }).first().click(),
    ]);
    await chooser.setFiles({
      name: "team-photo.png",
      mimeType: "image/png",
      buffer: Buffer.from(PNG_1X1_BASE64, "base64"),
    });
  }).toPass();
}

test.describe("Photo upload", () => {
  test.use({ viewport: { width: 1280, height: 1400 } });

  test("a chosen photo shows its upload tile, then a dismissible error when the upload is refused", async ({
    authenticatedPage,
    next,
  }) => {
    const refuse = Promise.withResolvers<void>();
    answerGameWithMedia(next, mockImageMedia());
    next.onFetch(
      answerGraphQL(({ query }) =>
        /\brequestUpload\s*[({]/.test(query)
          ? {
              data: null,
              errors: [{ message: "boom", extensions: { classification: "INTERNAL_ERROR" } }],
            }
          : undefined,
      ),
    );
    next.onFetch(holdRequestUploadUntil(refuse.promise));
    await authenticatedPage.goto("/en/game/game-1");

    await choosePhoto(authenticatedPage);

    await expect(authenticatedPage.getByText("Uploading…")).toBeVisible();
    await expect(authenticatedPage.getByText("team-photo.png")).toBeVisible();
    refuse.resolve();
    const dismiss = authenticatedPage.getByRole("button", { name: "Dismiss team-photo.png" });
    await expect(dismiss).toBeVisible();
    await dismiss.click();
    await expect(authenticatedPage.getByText("team-photo.png")).toHaveCount(0);
  });

  test("a photo that has arrived after the page was left is still added to the game", async ({
    authenticatedPage,
    next,
  }) => {
    const arrive = Promise.withResolvers<void>();
    const confirmed: string[] = [];
    answerGameWithMedia(next, mockImageMedia());
    next.onFetch(
      answerGraphQL(({ query }) => {
        if (/\brequestUpload\s*[({]/.test(query)) return mockRequestUploadResponse();
        if (!/\bconfirmGameMediaUpload\s*[({]/.test(query)) return undefined;
        confirmed.push(query);
        return {
          data: {
            confirmGameMediaUpload: {
              __typename: "ConfirmGameMediaUploadResponse",
              gameMedia: mockImageMedia({ id: "photo-late" }),
            },
          },
        };
      }),
    );
    await authenticatedPage.route("**/test-s3-put", async (route) => {
      await arrive.promise;
      await route.fulfill({ status: 200 });
    });
    await authenticatedPage.goto("/en/game/game-1");
    await waitUntilLive(
      authenticatedPage.getByRole("button", { name: "Upload media" }).first(),
    );
    const isBeingSent = authenticatedPage.waitForRequest("**/test-s3-put");
    await choosePhoto(authenticatedPage);
    await isBeingSent;

    await authenticatedPage
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "About" })
      .press("Enter");
    const about = authenticatedPage.getByRole("heading", { name: "Where Friends Come to Play" });
    await expect(about).toBeVisible();
    arrive.resolve();

    const messages = authenticatedPage.locator('[data-slot="toast"]');
    await expect(messages).toHaveText(["Media uploaded"]);
    expect(confirmed).toEqual([expect.stringContaining("resource-uploaded-1")]);
    await expect(about).toBeVisible();
  });

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the upload tile's spinner keeps turning, slowly", async ({
      authenticatedPage,
      next,
    }) => {
      const release = Promise.withResolvers<void>();
      answerGameWithMedia(next, mockImageMedia());
      next.onFetch(holdRequestUploadUntil(release.promise));
      await authenticatedPage.goto("/en/game/game-1");

      await choosePhoto(authenticatedPage);

      const spinner = authenticatedPage.locator('[data-slot="spinner"]');
      await expect(spinner).toBeVisible();
      await expect(spinner).toHaveCSS("animation-iteration-count", "infinite");
      await expect(spinner).toHaveCSS("animation-duration", "2s");
      release.resolve();
    });
  });
});
