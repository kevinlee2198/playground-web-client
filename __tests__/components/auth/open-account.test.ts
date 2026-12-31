import { refresh } from "next/cache";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/graphql/access-token", () => import("../../helpers/accepted-token"));
vi.mock("@/lib/env", () => ({ env: { API_SERVER_URL: "http://backend" } }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { openAccount } from "@/components/auth/open-account";
import { OpenAccountDocument } from "@/components/auth/open-account.generated";
import { AccountState } from "@/graphql/enums.generated";
import { answerWith, describeChange, stubBackend } from "../../helpers/game-action";

const answerOf = (state: AccountState) => ({
  openAccount: { __typename: "OpenAccountResponse" as const, account: { state } },
});

stubBackend();

describeChange("openAccount", {
  call: (owner) => openAccount(owner, "2002-03-03"),
  document: OpenAccountDocument,
  answer: answerOf(AccountState.ACTIVE),
  input: { birthDate: "2002-03-03" },
  checksInput: true,
});

it("leaves the page alone when there is no account, so that the reason stays on it", async () => {
  answerWith({ data: answerOf(AccountState.SIGN_IN_ENDED) });

  expect(await openAccount("subject", "2015-03-03")).toMatchObject({ kind: "worked" });

  expect(refresh).not.toHaveBeenCalled();
});
