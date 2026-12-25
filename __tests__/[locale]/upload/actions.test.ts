import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import {
  confirmGameMediaUpload,
  confirmUpload,
  deleteResource,
  requestChatMediaUpload,
  requestGameMediaUpload,
  requestProfilePictureUpload,
} from "@/app/[locale]/upload/actions";
import {
  ConfirmGameMediaUploadDocument,
  ConfirmUploadDocument,
  DeleteResourceDocument,
  RequestUploadDocument,
} from "@/app/[locale]/upload/upload.generated";
import type { Owner } from "@/lib/graphql/change";
import {
  answerWith,
  describeChange,
  sentRequests,
  stubBackend,
} from "../../helpers/game-action";

stubBackend();

const file = { filename: "photo.png", mimeType: "image/png", size: 2048 };

const target = {
  requestUpload: {
    __typename: "RequestUploadResponse" as const,
    uploadUrl: "https://storage.test/put",
    resourceId: "r1",
    uploadHeaders: [{ name: "content-type", value: "image/png" }],
  },
};

describe.each([
  {
    name: "requestProfilePictureUpload",
    call: (owner: Owner) => requestProfilePictureUpload(owner, file),
    context: { userProfilePicture: { placeholder: true } },
  },
  {
    name: "requestGameMediaUpload",
    call: (owner: Owner) => requestGameMediaUpload(owner, file, "7"),
    context: { gameMedia: { gameId: "7" } },
  },
  {
    name: "requestChatMediaUpload",
    call: (owner: Owner) => requestChatMediaUpload(owner, file, "3"),
    context: { chatMedia: { chatRoomId: "3" } },
  },
])("a request", ({ name, call, context }) => {
  describeChange(name, {
    call,
    document: RequestUploadDocument,
    answer: target,
    input: { ...file, context },
    refreshes: false,
    checksInput: true,
  });
});

describeChange("confirmUpload", {
  call: (owner) => confirmUpload(owner, "r1"),
  document: ConfirmUploadDocument,
  answer: { confirmUpload: { __typename: "ConfirmUploadResponse" } },
  input: { resourceId: "r1" },
  checksInput: true,
});

describeChange("confirmGameMediaUpload", {
  call: (owner) => confirmGameMediaUpload(owner, "r1"),
  document: ConfirmGameMediaUploadDocument,
  answer: { confirmGameMediaUpload: { __typename: "ConfirmGameMediaUploadResponse" } },
  input: { resourceId: "r1" },
  checksInput: true,
});

describeChange("deleteResource", {
  call: (owner) => deleteResource(owner, "r1"),
  document: DeleteResourceDocument,
  answer: { deleteResource: { __typename: "DeleteResourceResponse" } },
  input: { resourceId: "r1" },
});

describe("the check of a file before it is requested", () => {
  it("accepts a filename and MIME type of exactly the longest length", async () => {
    answerWith({ data: target });

    await requestProfilePictureUpload("subject", {
      ...file,
      filename: "a".repeat(255),
      mimeType: `image/${"a".repeat(121)}`,
    });

    expect(sentRequests()).toHaveLength(1);
  });

  it.each([
    ["filename", { ...file, filename: "\u{1F3C0}".repeat(128) }],
    ["MIME type", { ...file, mimeType: `image/${"\u{1F3C0}".repeat(61)}` }],
  ])("sends nothing when the %s has too many UTF-16 units", async (_name, tooLong) => {
    await expect(requestProfilePictureUpload("subject", tooLong)).rejects.toThrow();

    expect(sentRequests()).toEqual([]);
  });
});
