import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/auth-headers", () => ({
  getAuthHeaders: vi.fn().mockResolvedValue({ Authorization: "Bearer token" }),
}));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  AddGameMediaLinkDocument,
  DeleteGameMediaDocument,
  ResolveUrlDocument,
} from "@/app/[locale]/game/game-media.generated";
import {
  addGameMediaLink,
  deleteGameMedia,
  resolveUrl,
} from "@/app/[locale]/game/media-actions";
import {
  answerWith,
  failRequest,
  sentRequests,
  signedIn,
  stubBackend,
} from "../../helpers/game-action";

const URL = "https://example.com/v1";

const preview = {
  __typename: "ResolveUrlResponse",
  type: "VIDEO",
  source: "YOUTUBE",
  resolvedUrl: URL,
  title: null,
  description: "The last two minutes",
  thumbnailUrl: null,
};

const video = {
  __typename: "VideoMedia",
  id: "v1",
  source: "YOUTUBE",
  url: URL,
  thumbnailUrl: null,
  title: "Final minutes",
  description: null,
  embedWidth: 560,
  embedHeight: 315,
  addedBy: { id: "10", displayName: "Bob J", username: "bob" },
  createdAt: "2026-03-10T19:00:00.000Z",
  updatedAt: null,
};
const embedUrl = "https://example.com/embed/v1";

stubBackend();

describe.each([
  {
    name: "resolveUrl",
    call: () => resolveUrl(URL, "7"),
    document: ResolveUrlDocument,
    answer: preview,
    result: { success: true, data: preview },
    failure: "Failed to resolve URL",
  },
  {
    name: "addGameMediaLink",
    call: () => addGameMediaLink(URL, "7"),
    document: AddGameMediaLinkDocument,
    answer: {
      __typename: "AddGameMediaLinkResponse",
      gameMedia: { ...video, videoEmbedUrl: embedUrl },
    },
    result: { success: true, gameMedia: { ...video, embedUrl } },
    failure: "Failed to add media link",
  },
])("$name", ({ name, call, document, answer, result, failure }) => {
  it("sends the address and the game, and returns the outcome", async () => {
    answerWith({ data: { [name]: answer } });

    expect(await call()).toEqual(result);

    const [{ headers, query, variables }] = sentRequests();
    expect(headers).toMatchObject(signedIn);
    expect(query).toBe(document);
    expect(variables).toEqual({ input: { url: URL, gameId: "7" } });
  });

  it.each([
    ["DuplicateMediaError", { existingGameMediaId: "v0" }],
    ["UrlResolutionError", { errorCode: "UNSUPPORTED_URL" }],
    ["RateLimitedError", { retryAfterSeconds: 30 }],
    ["GameNotFoundError", {}],
    ["GameNotInProgressError", {}],
    ["ErrorOfANewerServer", {}],
  ])("passes on what the dialog needs from %s", async (errorType, fields) => {
    answerWith({
      data: {
        [name]: { __typename: errorType, message: "No", ...fields, secret: "x" },
      },
    });

    expect(await call()).toStrictEqual({
      success: false,
      errorType,
      message: "No",
      ...fields,
    });
  });

  it("fails when errors come with the data", async () => {
    answerWith({ data: { [name]: answer }, errors: [{ message: "Not allowed" }] });

    expect(await call()).toStrictEqual({
      success: false,
      errorType: "GRAPHQL_ERROR",
      message: "Not allowed",
    });
  });

  it("returns its own message when the request fails", async () => {
    failRequest();

    expect(await call()).toStrictEqual({
      success: false,
      errorType: "UNEXPECTED_ERROR",
      message: failure,
    });
  });
});

describe("deleteGameMedia", () => {
  it("sends the id", async () => {
    answerWith({
      data: { deleteGameMedia: { __typename: "DeleteGameMediaResponse", id: "v1" } },
    });

    expect(await deleteGameMedia("v1")).toStrictEqual({ success: true });

    const [{ headers, query, variables }] = sentRequests();
    expect(headers).toMatchObject(signedIn);
    expect(query).toBe(DeleteGameMediaDocument);
    expect(variables).toEqual({ input: { id: "v1" } });
  });

  it("returns only the type and the message of an error in the union", async () => {
    answerWith({
      data: {
        deleteGameMedia: {
          __typename: "GameMediaNotFoundError",
          message: "Gone",
          secret: "x",
        },
      },
    });

    expect(await deleteGameMedia("v1")).toStrictEqual({
      success: false,
      errorType: "GameMediaNotFoundError",
      message: "Gone",
    });
  });

  it("returns its own message when the request fails", async () => {
    failRequest();

    expect(await deleteGameMedia("v1")).toStrictEqual({
      success: false,
      errorType: "UNEXPECTED_ERROR",
      message: "Failed to delete media",
    });
  });
});
