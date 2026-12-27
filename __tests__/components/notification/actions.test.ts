import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { markNotificationsRead } from "@/components/notification/actions";
import { ReadNotificationsDocument } from "@/components/notification/actions.generated";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

describeChange("markNotificationsRead", {
  call: (owner) => markNotificationsRead(owner, "2026-12-26T09:00:00.123456Z"),
  document: ReadNotificationsDocument,
  answer: { readNotifications: { __typename: "ReadNotificationsResponse" } },
  input: { upTo: "2026-12-26T09:00:00.123456Z" },
  refreshes: false,
});
