import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/lib/graphql/access-token";
import { validateDocument, validateOperation } from "../helpers/schema-contract";

const { query, authQuery, authMutate, exchange } = vi.hoisted(() => ({
  query: vi.fn(),
  authQuery: vi.fn(),
  authMutate: vi.fn(),
  exchange: vi.fn(),
}));

vi.mock("@/lib/graphql-request", () => ({ query, authQuery, authMutate }));
vi.mock("@/lib/graphql/exchange", () => ({ exchange }));
vi.mock("@/components/playground/page-for", () => ({
  pageFor: (_needs: string, render: (viewer: Viewer) => Promise<unknown>) =>
    render({ subject: "subject", session: "session", name: "Bob" }),
}));

import * as chat from "@/app/[locale]/chat/actions";
import ChatPage from "@/app/[locale]/chat/page";
import * as upload from "@/app/[locale]/upload/actions";
import * as user from "@/app/[locale]/user/[username]/actions";
import UserProfilePage, { generateMetadata } from "@/app/[locale]/user/[username]/page";
import { fetchCurrentUser } from "@/components/auth/actions";

const params = Promise.resolve({ locale: "en", username: "bob" });

beforeEach(() => {
  query.mockResolvedValue({ data: null, errors: [] });
  authQuery.mockResolvedValue({ data: null, errors: [] });
  authMutate.mockResolvedValue({ data: null, errors: [{ message: "Not answered" }] });
  exchange.mockResolvedValue({ kind: "answer", data: null, errors: [] });
});

describe("requests without a typed document match the schema", () => {
  it("the chat page", async () => {
    await ChatPage({ searchParams: Promise.resolve({}) });

    expect(authQuery).toHaveBeenCalledTimes(1);
    expect(validateOperation("query", authQuery.mock.calls[0][0])).toEqual([]);
  });

  it("the title of the profile page", async () => {
    await generateMetadata({ params });

    expect(query).toHaveBeenCalledTimes(1);
    expect(validateOperation("query", query.mock.calls[0][0])).toEqual([]);
  });

  it("the profile page", async () => {
    await expect(UserProfilePage({ params })).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");

    expect(authQuery).toHaveBeenCalledTimes(1);
    expect(validateOperation("query", authQuery.mock.calls[0][0])).toEqual([]);
  });

  it("the current user", async () => {
    await fetchCurrentUser();

    expect(exchange).toHaveBeenCalledTimes(1);
    expect(validateDocument(exchange.mock.calls[0][0].query)).toEqual([]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["loadChatRooms", () => chat.loadChatRooms(20, "cursor")],
    ["loadMessages", () => chat.loadMessages("1", 20, "cursor")],
    ["loadMutualFollows", () => chat.loadMutualFollows(20, "cursor")],
  ])("the query of %s", async (_name, send) => {
    await send();

    expect(authQuery).toHaveBeenCalledTimes(1);
    expect(validateOperation("query", authQuery.mock.calls[0][0])).toEqual([]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["createDirectMessage", () => chat.createDirectMessage("1")],
    ["createGroupChat", () => chat.createGroupChat("Friends", ["1"])],
    ["sendMessage", () => chat.sendMessage("1", "Hello", "2")],
    ["updateMessage", () => chat.updateMessage("1", "Hello")],
    ["deleteMessage", () => chat.deleteMessage("1")],
    ["addMember", () => chat.addMember("1", "2")],
    ["updateMemberRole", () => chat.updateMemberRole("1", "2", "ADMIN")],
    ["leaveChat", () => chat.leaveChat("1")],
    ["removeMember", () => chat.removeMember("1", "2")],
    ["requestGameMediaUpload", () => upload.requestGameMediaUpload("a.png", "image/png", 1, "1")],
    ["requestChatMediaUpload", () => upload.requestChatMediaUpload("a.png", "image/png", 1, "1")],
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
