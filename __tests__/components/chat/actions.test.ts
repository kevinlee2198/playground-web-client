import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { markChatRoomRead } from "@/components/chat/actions";
import { ReadChatRoomDocument } from "@/components/chat/actions.generated";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

describeChange("markChatRoomRead", {
  call: (owner) => markChatRoomRead(owner, { chatRoomId: "1", messageId: "2" }),
  document: ReadChatRoomDocument,
  answer: { readChatRoom: { __typename: "ReadChatRoomResponse" } },
  input: { chatRoomId: "1", messageId: "2" },
  refreshes: false,
});
