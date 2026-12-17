import type { Page } from "@playwright/test";
import { http, HttpResponse, passthrough } from "msw";
import { test, expect, withMeGuard } from "../fixtures/test-fixtures";
import {
  mockGameDetailResponse,
  mockGameViewerCan,
} from "../fixtures/mock-data/games";
import { mockMeResponse } from "../fixtures/mock-data/me";
import { buildConnection } from "../fixtures/mock-data/connection";
import { PNG_1X1_BASE64 } from "../fixtures/mock-data/chat";
import {
  mockImageMedia,
  mockVideoMedia,
  mockLivestreamMedia,
  mockLinkMedia,
  mockResolveUrlResponse,
  mockAddGameMediaLinkResponse,
  mockDuplicateMediaError,
} from "../fixtures/mock-data/game-media";

const inProgressOwnerCan = () =>
  mockGameViewerCan({
    update: true,
    end: true,
    enterStats: true,
    addParticipants: true,
    addMedia: true,
    moderateMedia: true,
  });

function gameWithMedia(...mediaItems: Record<string, unknown>[]) {
  return () =>
    mockGameDetailResponse({
      gameStatus: "IN_PROGRESS",
      viewerCan: inProgressOwnerCan(),
      media: buildConnection(mediaItems),
    });
}

function multiOperationHandler(
  responses: Record<string, () => unknown>,
) {
  return [
    http.post("*/graphql", async ({ request }) => {
      const body = (await request.json()) as { query: string };
      const queryStr = body.query;

      if (/\bme\s*\{/.test(queryStr)) {
        return HttpResponse.json(mockMeResponse());
      }

      for (const [field, factory] of Object.entries(responses)) {
        if (new RegExp(`\\b${field}\\s*[({]`).test(queryStr)) {
          return HttpResponse.json(factory() as Record<string, unknown>);
        }
      }

      return HttpResponse.json({ data: {} });
    }),
    http.all("*", () => passthrough()),
  ];
}

test.describe("Game Media Gallery", () => {
  test("renders uploaded image in gallery", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      withMeGuard(gameWithMedia(mockImageMedia({ title: "My Photo" }))),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByAltText("My Photo"),
    ).toBeVisible();
  });

  test("renders video embed thumbnail in gallery", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(withMeGuard(gameWithMedia(mockVideoMedia())));
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByAltText("Game Highlights"),
    ).toBeVisible();
  });

  test("renders link card in gallery", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      withMeGuard(
        gameWithMedia(
          mockLinkMedia({ title: "Game Recap Article", thumbnailUrl: null }),
        ),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("Game Recap Article").first(),
    ).toBeVisible();
  });

  test("renders mixed media types", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      withMeGuard(
        gameWithMedia(
          mockImageMedia({ id: "img-1", title: "Photo 1" }),
          mockVideoMedia({ id: "vid-1", title: "Video 1" }),
          mockLinkMedia({
            id: "link-1",
            title: "Article 1",
            thumbnailUrl: null,
          }),
        ),
      ),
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
    msw,
  }) => {
    msw.use(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "IN_PROGRESS",
          viewerGameRole: "OWNER",
          viewerCan: inProgressOwnerCan(),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText(/no media yet/i),
    ).toBeVisible();
  });
});

test.describe("Livestream Display", () => {
  test("renders livestream section above gallery", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      withMeGuard(
        gameWithMedia(
          mockLivestreamMedia({ title: "Live Game Stream" }),
          mockImageMedia({ id: "img-1" }),
        ),
      ),
    );
    // The livestream iframe loads on render, and goto waits for its "load";
    // stub the embed so the test doesn't depend on reaching YouTube.
    await authenticatedPage.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "" }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await expect(
      authenticatedPage.getByText("LIVE").first(),
    ).toBeVisible();
    await expect(
      authenticatedPage.getByText("Live Game Stream").first(),
    ).toBeVisible();
  });
});

test.describe("Add Link Dialog", () => {
  test("opens dialog and shows URL input", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      withMeGuard(() =>
        mockGameDetailResponse({
          gameStatus: "IN_PROGRESS",
          viewerGameRole: "OWNER",
          viewerCan: inProgressOwnerCan(),
        }),
      ),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    await expect(
      authenticatedPage.getByLabel(/url/i),
    ).toBeVisible();
  });

  test("resolves URL and shows preview", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      ...multiOperationHandler({
        game: () =>
          mockGameDetailResponse({
            gameStatus: "IN_PROGRESS",
            viewerGameRole: "OWNER",
            viewerCan: inProgressOwnerCan(),
          }),
        resolveUrl: () => mockResolveUrlResponse(),
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    const urlInput = authenticatedPage.getByLabel(/url/i);
    await expect(urlInput).toBeVisible();
    await urlInput.fill("https://www.youtube.com/watch?v=abc123");
    await authenticatedPage.getByRole("button", { name: /preview/i }).click();
    await expect(
      authenticatedPage.getByText("Test Video Title").first(),
    ).toBeVisible({ timeout: 10000 });
  });

  test("confirms link and adds media to gallery", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      ...multiOperationHandler({
        game: () =>
          mockGameDetailResponse({
            gameStatus: "IN_PROGRESS",
            viewerGameRole: "OWNER",
            viewerCan: inProgressOwnerCan(),
          }),
        resolveUrl: () => mockResolveUrlResponse(),
        addGameMediaLink: () =>
          mockAddGameMediaLinkResponse({ title: "Added Video" }),
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    const urlInput = authenticatedPage.getByLabel(/url/i);
    await expect(urlInput).toBeVisible();
    await urlInput.fill("https://www.youtube.com/watch?v=abc123");
    await authenticatedPage.getByRole("button", { name: /preview/i }).click();
    const previewTitle = authenticatedPage.getByText("Test Video Title").first();
    await expect(previewTitle).toBeVisible({ timeout: 10000 });
    await authenticatedPage.getByRole("button", { name: /^add$/i }).click();
    await expect(
      authenticatedPage.getByText(/link added/i).first(),
    ).toBeVisible({ timeout: 10000 });
  });

  test("shows duplicate error when URL already exists", async ({
    authenticatedPage,
    msw,
  }) => {
    msw.use(
      ...multiOperationHandler({
        game: () =>
          mockGameDetailResponse({
            gameStatus: "IN_PROGRESS",
            viewerGameRole: "OWNER",
            viewerCan: inProgressOwnerCan(),
          }),
        resolveUrl: () => mockDuplicateMediaError(),
      }),
    );
    await authenticatedPage.goto("/en/game/game-1");
    await authenticatedPage.getByRole("button", { name: /add link/i }).click();
    const urlInput = authenticatedPage.getByLabel(/url/i);
    await expect(urlInput).toBeVisible();
    await urlInput.fill("https://www.youtube.com/watch?v=abc123");
    await authenticatedPage.getByRole("button", { name: /preview/i }).click();
    await expect(
      authenticatedPage.getByText(/already been added/i).first(),
    ).toBeVisible({ timeout: 10000 });
  });
});

test.describe("Public Game (Unauthenticated)", () => {
  test("unauthenticated user can view public game media", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/game/game-1");
    await expect(
      unauthenticatedPage.getByLabel(/basketball/i).first(),
    ).toBeVisible();
  });

  test("unauthenticated user does not see upload or add link buttons", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/game/game-1");
    await expect(
      unauthenticatedPage.getByRole("button", { name: /add link/i }),
    ).not.toBeVisible();
    await expect(
      unauthenticatedPage.getByRole("button", { name: /upload/i }),
    ).not.toBeVisible();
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
    msw,
  }) => {
    const refuse = Promise.withResolvers<void>();
    msw.use(
      ...multiOperationHandler({
        requestUpload: () => ({
          data: null,
          errors: [{ message: "boom", extensions: { classification: "INTERNAL_ERROR" } }],
        }),
        game: gameWithMedia(mockImageMedia()),
      }),
    );
    msw.use(
      http.post("*/graphql", async ({ request }) => {
        const body = (await request.clone().json()) as { query: string };
        if (/\brequestUpload\s*[({]/.test(body.query)) await refuse.promise;
        return undefined;
      }),
    );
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

  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("the upload tile's spinner keeps turning, slowly", async ({
      authenticatedPage,
      msw,
    }) => {
      const release = Promise.withResolvers<void>();
      msw.use(...multiOperationHandler({ game: gameWithMedia(mockImageMedia()) }));
      msw.use(
        http.post("*/graphql", async ({ request }) => {
          const body = (await request.clone().json()) as { query: string };
          if (/\brequestUpload\s*[({]/.test(body.query)) await release.promise;
          return undefined;
        }),
      );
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
