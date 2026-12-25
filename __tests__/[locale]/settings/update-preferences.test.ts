import { vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { updatePreferences } from "@/app/[locale]/settings/actions";
import { UpdateUserPreferencesDocument } from "@/app/[locale]/settings/settings.generated";
import { describeChange, stubBackend } from "../../helpers/game-action";

stubBackend();

describeChange("updatePreferences", {
  call: (owner) => updatePreferences(owner, { showGameHistory: false }),
  document: UpdateUserPreferencesDocument,
  answer: { updateUserPreferences: { __typename: "UpdateUserPreferencesResponse" } },
  input: { showGameHistory: false },
});
