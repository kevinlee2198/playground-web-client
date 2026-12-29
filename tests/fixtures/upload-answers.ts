import type { NextFixture } from "next/experimental/testmode/playwright";
import { RequestUploadDocument } from "@/lib/upload/upload.generated";
import { answer } from "./graphql-mock";
import { PNG_1X1_BASE64 } from "./mock-data/chat";

export function pngFile(name: string) {
  return { name, mimeType: "image/png", buffer: Buffer.from(PNG_1X1_BASE64, "base64") };
}

export function acceptUpload(next: NextFixture) {
  let position = 0;
  next.onFetch(
    answer(RequestUploadDocument, () => {
      position += 1;
      return {
        data: {
          requestUpload: {
            __typename: "RequestUploadResponse" as const,
            uploadUrl: `/test-s3-put/${position}`,
            resourceId: `resource-${position}`,
            uploadHeaders: [
              { name: "content-type", value: "image/webp" },
              { name: "if-none-match", value: "*" },
            ],
          },
        },
      };
    }),
  );
}
