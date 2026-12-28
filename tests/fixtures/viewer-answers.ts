import type { NextFixture } from "next/experimental/testmode/playwright";
import { ViewerIdDocument } from "@/components/auth/viewer-id.generated";
import { answer } from "./graphql-mock";
import { TEST_BACKEND_USER_ID } from "./test-ids";

export function answerViewer(next: NextFixture) {
  next.onFetch(answer(ViewerIdDocument, () => ({ data: { me: { id: TEST_BACKEND_USER_ID } } })));
}
