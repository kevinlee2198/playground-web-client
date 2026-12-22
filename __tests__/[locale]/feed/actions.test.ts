import { beforeEach, describe, expect, it, vi } from "vitest";

const { authRequest } = vi.hoisted(() => ({ authRequest: vi.fn() }));

vi.mock("@/lib/graphql/request", () => ({ authRequest }));

import { loadFeedGames } from "@/app/[locale]/feed/actions";
import { FeedGamesDocument } from "@/app/[locale]/feed/feed.generated";
import { basketballGameList } from "../../helpers/basketball-game-card";

const feed = basketballGameList();

beforeEach(() => {
  authRequest.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("loadFeedGames", () => {
  it("returns the first page of the feed", async () => {
    authRequest.mockResolvedValue({ data: { followingActivityFeed: feed } });

    expect(await loadFeedGames()).toEqual(feed);
    expect(authRequest).toHaveBeenCalledExactlyOnceWith(FeedGamesDocument, {
      first: 10,
      after: undefined,
    });
  });

  it("asks for the page after a cursor", async () => {
    authRequest.mockResolvedValue({ data: { followingActivityFeed: feed } });

    await loadFeedGames(10, "cursor123");

    expect(authRequest).toHaveBeenCalledExactlyOnceWith(FeedGamesDocument, {
      first: 10,
      after: "cursor123",
    });
  });

  it("returns the games when errors came with them", async () => {
    authRequest.mockResolvedValue({
      data: { followingActivityFeed: feed },
      errors: [{ message: "part of it failed" }],
    });

    expect(await loadFeedGames()).toEqual(feed);
  });

  it("returns null when there is no data", async () => {
    authRequest.mockResolvedValue({ data: null, errors: [{ message: "Unauthorized" }] });

    expect(await loadFeedGames()).toBeNull();
  });

  it("returns null when the request throws", async () => {
    authRequest.mockRejectedValue(new Error("Network failure"));

    expect(await loadFeedGames()).toBeNull();
  });
});
