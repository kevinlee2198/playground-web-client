import { expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));

import { loadCurrentUser } from "@/components/auth/reads/load-current-user";
import { AccountState } from "@/graphql/enums.generated";
import { mockCurrentUser } from "../../../tests/fixtures/mock-data/me";
import { answerWith, sentRequests, stubBackend } from "../../helpers/game-action";

const unauthorized = { message: "", extensions: { classification: "UNAUTHORIZED" } };

const operations = () => sentRequests().map(({ operationName }) => operationName);

stubBackend();

it("asks only for the person when there is an account", async () => {
  const me = mockCurrentUser();
  answerWith({ data: { me } });

  expect(await loadCurrentUser({})).toEqual({ kind: "loaded", data: me });
  expect(operations()).toEqual(["CurrentUser"]);
});

it.each([AccountState.NEEDS_BIRTH_DATE, AccountState.SIGN_IN_ENDED])(
  "says that there is no account while the state is %s",
  async (state) => {
    answerWith({ data: { me: null, myAccount: { state } }, errors: [unauthorized] });

    expect(await loadCurrentUser({})).toEqual({ kind: "loaded", data: null });
    expect(operations()).toEqual(["CurrentUser", "MyAccount"]);
  },
);

it.each([
  ["there is one", { myAccount: { state: AccountState.ACTIVE } }],
  ["nobody says", { myAccount: null }],
])("fails when the person cannot be read and, about the account, %s", async (_what, data) => {
  answerWith({ data: { me: null, ...data }, errors: [unauthorized] });

  expect(await loadCurrentUser({})).toEqual({ kind: "failed" });
});
