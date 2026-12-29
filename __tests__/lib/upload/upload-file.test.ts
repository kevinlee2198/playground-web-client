import { beforeEach, describe, expect, it, vi } from "vitest";

const { uploadToS3 } = vi.hoisted(() => ({ uploadToS3: vi.fn() }));

vi.mock("@/lib/upload/s3-upload", () => ({ uploadToS3 }));

import type { ChangeError, Outcome } from "@/lib/graphql/change";
import { uploadFailureMessage, uploadFile, type UploadTarget } from "@/lib/upload/upload-file";

const file = new File(["x"], "photo.png", { type: "image/png" });

const target: UploadTarget = {
  __typename: "RequestUploadResponse",
  uploadUrl: "https://storage.test/put",
  resourceId: "r1",
  uploadHeaders: [{ name: "content-type", value: "image/png" }],
};

const refused: Outcome<never, ChangeError> = {
  kind: "refused",
  error: { __typename: "InputError", reference: "reference-1" },
};

const request = vi.fn<() => Promise<Outcome<UploadTarget, ChangeError>>>();
const confirm = vi.fn<(resourceId: string) => Promise<Outcome<string, ChangeError>>>();

beforeEach(() => {
  vi.resetAllMocks();
  request.mockResolvedValue({ kind: "worked", data: target });
  uploadToS3.mockResolvedValue({ success: true });
  confirm.mockResolvedValue({ kind: "worked", data: "confirmed" });
});

describe("uploadFile", () => {
  it("sends the file where it was told to, and returns what the confirmation answered", async () => {
    expect(await uploadFile(file, request, confirm)).toEqual({
      kind: "worked",
      data: "confirmed",
    });

    expect(uploadToS3).toHaveBeenCalledExactlyOnceWith(
      file,
      target.uploadUrl,
      target.uploadHeaders,
    );
    expect(confirm).toHaveBeenCalledExactlyOnceWith("r1");
  });

  it("sends nothing when the request did not work", async () => {
    request.mockResolvedValue(refused);

    expect(await uploadFile(file, request, confirm)).toEqual(refused);
    expect(uploadToS3).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it("does not confirm a file that did not arrive", async () => {
    uploadToS3.mockResolvedValue({ success: false });

    expect(await uploadFile(file, request, confirm)).toEqual({ kind: "failed" });
    expect(confirm).not.toHaveBeenCalled();
  });

  it("returns why the confirmation did not work", async () => {
    confirm.mockResolvedValue(refused);

    expect(await uploadFile(file, request, confirm)).toEqual(refused);
  });
});

function refusedWith(typename: ChangeError["__typename"]): Outcome<never, ChangeError> {
  return { kind: "refused", error: { __typename: typename, reference: "reference-1" } };
}

describe("uploadFailureMessage", () => {
  it.each<[string, Outcome<never, ChangeError>, string | null]>([
    ["RefusedError", refusedWith("RefusedError"), "common.outcomes.refused"],
    ["InputError", refusedWith("InputError"), "common.errors.invalidFile"],
    ["RateLimitedError", refusedWith("RateLimitedError"), "common.outcomes.tooMany"],
    ["signIn", { kind: "signIn" }, "common.outcomes.signIn"],
    ["failed", { kind: "failed" }, "common.outcomes.failed"],
    ["differentPerson", { kind: "differentPerson" }, null],
  ])("names the message for %s", (_name, outcome, message) => {
    expect(uploadFailureMessage(outcome)).toBe(message);
  });
});
