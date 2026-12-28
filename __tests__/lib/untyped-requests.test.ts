import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateOperation } from "../helpers/schema-contract";

const { authMutate } = vi.hoisted(() => ({ authMutate: vi.fn() }));

vi.mock("@/lib/graphql-request", () => ({ authMutate }));

import * as user from "@/app/[locale]/user/[username]/actions";

beforeEach(() => {
  authMutate.mockResolvedValue({ data: null, errors: [{ message: "Not answered" }] });
});

describe("requests without a typed document match the schema", () => {
  it.each<[string, () => Promise<unknown>]>([
    ["followUser", () => user.followUser("1")],
    ["unfollowUser", () => user.unfollowUser("1")],
    ["removeFollower", () => user.removeFollower("1")],
    ["blockUser", () => user.blockUser("1")],
    ["unblockUser", () => user.unblockUser("1")],
  ])("the mutation of %s", async (_name, send) => {
    await send();

    expect(authMutate).toHaveBeenCalledTimes(1);
    expect(validateOperation("mutation", authMutate.mock.calls[0][0])).toEqual([]);
  });
});
