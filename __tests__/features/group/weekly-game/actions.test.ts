import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { setAlwaysIn } from "@/features/group/weekly-game/actions";
import { SetAlwaysInDocument } from "@/features/group/weekly-game/actions.generated";
import { describeChange, stubBackend } from "../../../helpers/game-action";

stubBackend();

const variables = { seriesId: "series-1", alwaysIn: true };
describeChange("setAlwaysIn", {
  call: (owner) => setAlwaysIn(owner, variables),
  document: SetAlwaysInDocument,
  answer: { setAlwaysIn: { __typename: "SetAlwaysInResponse" } },
  variables,
});
