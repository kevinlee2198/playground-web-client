import type { Locator, Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright";
import { SearchUsersDocument } from "@/features/search/reads/search-users.generated";
import { FollowUserDocument } from "@/features/people/actions.generated";
import { test, expect } from "../fixtures/test-fixtures";
import { answerFeed, answerProfileGames } from "../fixtures/game-list-answers";
import { answer } from "../fixtures/graphql-mock";
import { waitUntilLive } from "../fixtures/live-control";
import { mockFoundUser, mockFoundUsers } from "../fixtures/mock-data/search";
import { answerProfile } from "../fixtures/profile-answers";

const alice = mockFoundUser({ id: "alice", username: "alice", displayName: "Alice" });
const bob = mockFoundUser({ id: "bob", username: "bob", displayName: "Bob" });

function answerSearches(next: NextFixture) {
  next.onFetch(
    answer(SearchUsersDocument, ({ input }) => ({
      data: { searchUsers: mockFoundUsers([input.query === "bob" ? bob : alice]) },
    })),
  );
}

async function waitUntilSubmitIsHandled(box: Locator) {
  await box.fill("");
  await expect
    .poll(() =>
      box.evaluate((input: HTMLInputElement) => {
        let isHandled = false;
        window.addEventListener(
          "submit",
          (event) => {
            isHandled = event.defaultPrevented;
            event.preventDefault();
          },
          { once: true },
        );
        input.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
        return isHandled;
      }),
    )
    .toBe(true);
}

function isOnTop(element: Locator) {
  return element.evaluate((node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });
}

async function openAboutWithRecentSearches(page: Page, searches: string[]) {
  await page.addInitScript((recent) => {
    localStorage.setItem("playground-recent-searches", JSON.stringify(recent));
  }, searches);
  await page.goto("/en/resource/about");
  const box = page.getByRole("navigation").getByPlaceholder("Search users…");
  await waitUntilSubmitIsHandled(box);
  await box.blur();
  return box;
}

test.describe("Search Page", () => {
  test("[CRITICAL] renders without auth", async ({ unauthenticatedPage }) => {
    await unauthenticatedPage.goto("/en/search");
    await expect(
      unauthenticatedPage.getByRole("heading", { name: "Search" }),
    ).toBeVisible();
  });

  test("[CRITICAL] search input is visible", async ({
    unauthenticatedPage,
  }) => {
    await unauthenticatedPage.goto("/en/search");
    await expect(
      unauthenticatedPage.getByPlaceholder(/search/i).first(),
    ).toBeVisible();
  });

  test("search results render with query param", async ({
    unauthenticatedPage,
    next,
  }) => {
    next.onFetch(
      answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers() } })),
    );
    await unauthenticatedPage.goto("/en/search?q=found");
    await expect(unauthenticatedPage.getByText("Found User")).toBeVisible();
  });

  test("loads more of the people found, as the signed-in person", async ({
    authenticatedPage: page,
    next,
  }) => {
    next.onFetch(
      answer(SearchUsersDocument, ({ input, first, after }, headers) => {
        const isExpected = input.query === "ali" && first === 20 && headers.has("authorization");
        if (!isExpected) return { data: { searchUsers: mockFoundUsers([]) } };
        if (after === "after-alice") return { data: { searchUsers: mockFoundUsers([bob]) } };
        return {
          data: {
            searchUsers: {
              ...mockFoundUsers([alice]),
              pageInfo: { hasNextPage: true, endCursor: "after-alice" },
            },
          },
        };
      }),
    );
    await page.goto("/en/search?q=ali");
    const main = page.getByRole("main");

    await main.getByRole("button", { name: "Load More" }).click();

    await expect(main.getByText("Bob", { exact: true })).toBeVisible();
    await expect(main.getByText("Alice", { exact: true })).toBeVisible();
  });

  test("following somebody on the second page keeps both pages and the place", async ({
    authenticatedPage: page,
    next,
  }) => {
    const people = Array.from({ length: 40 }, (_, i) =>
      mockFoundUser({
        id: `person-${i + 1}`,
        username: `person${i + 1}`,
        displayName: `Person ${i + 1}`,
        viewerFollowsUser: false,
        userFollowsViewer: false,
      }),
    );
    const asked: unknown[] = [];
    next.onFetch(
      answer(SearchUsersDocument, ({ after }) => {
        asked.push(after);
        const searchUsers = after
          ? mockFoundUsers(people.slice(20))
          : {
              ...mockFoundUsers(people.slice(0, 20)),
              pageInfo: { hasNextPage: true, endCursor: "after-20" },
            };
        return { data: { searchUsers } };
      }),
    );
    next.onFetch(
      answer(FollowUserDocument, ({ input }) => {
        expect(input).toEqual({ userId: "person-35" });
        return { data: { followUser: { __typename: "FollowUserResponse" as const } } };
      }),
    );
    await page.goto("/en/search?q=person");
    const main = page.getByRole("main");
    const loadMore = main.getByRole("button", { name: "Load More" });
    await waitUntilLive(loadMore);
    await loadMore.click();
    const follow = main.getByRole("button", { name: "Follow Person 35", exact: true });
    await follow.scrollIntoViewIfNeeded();
    const place = await page.evaluate(() => window.scrollY);
    expect(place).toBeGreaterThan(0);

    await follow.click();

    await expect(main.getByRole("button", { name: "Unfollow Person 35" })).toBeEnabled();
    await expect(main.getByRole("link", { name: /^Person \d+/ })).toHaveCount(40);
    expect(await page.evaluate(() => window.scrollY)).toBe(place);
    expect(asked).toEqual([undefined, "after-20"]);
  });

  test("a person followed from the search is still followed after Back", async ({
    authenticatedPage: page,
    next,
  }) => {
    const person = { ...bob, viewerFollowsUser: false, userFollowsViewer: false };
    next.onFetch(
      answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([person]) } })),
    );
    next.onFetch(
      answer(FollowUserDocument, () => {
        person.viewerFollowsUser = true;
        return { data: { followUser: { __typename: "FollowUserResponse" as const } } };
      }),
    );
    await page.goto("/en/search?q=bob");
    const main = page.getByRole("main");
    const follow = main.getByRole("button", { name: "Follow Bob", exact: true });
    await waitUntilLive(follow);
    await follow.click();
    await expect(main.getByRole("button", { name: "Unfollow Bob" })).toBeEnabled();

    await page.getByRole("link", { name: "About", exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/en\/resource\/about$/);
    await expect(main.getByText("Bob", { exact: true })).toHaveCount(0);
    await page.goBack();

    await expect(main.getByText("Bob", { exact: true })).toBeVisible();
    await expect(main.getByRole("button", { name: "Unfollow Bob" })).toBeVisible();
  });

  test("a refused follow on the second page starts the list again, with the focus on the title", async ({
    authenticatedPage: page,
    next,
  }) => {
    const [ada, ben] = [alice, bob].map((person) => ({
      ...person,
      viewerFollowsUser: false,
      userFollowsViewer: false,
    }));
    next.onFetch(
      answer(SearchUsersDocument, ({ after }) => ({
        data: {
          searchUsers: after
            ? mockFoundUsers([ben])
            : {
                ...mockFoundUsers([ada]),
                pageInfo: { hasNextPage: true, endCursor: "after-alice" },
              },
        },
      })),
    );
    next.onFetch(
      answer(FollowUserDocument, () => ({
        data: { followUser: { __typename: "RefusedError" as const, reference: "reference-1" } },
      })),
    );
    await page.goto("/en/search?q=people");
    const main = page.getByRole("main");
    const loadMore = main.getByRole("button", { name: "Load More" });
    await waitUntilLive(loadMore);
    await loadMore.click();

    await main.getByRole("button", { name: "Follow Bob" }).press("Enter");

    await expect(main.getByText("Bob", { exact: true })).toHaveCount(0);
    await expect(loadMore).toBeVisible();
    await expect(main.getByRole("heading", { name: "Search" })).toBeFocused();
  });

  test("a search from the navbar shows its results and its text in the box", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerSearches(next);
    await page.goto("/en/search?q=ali");
    const main = page.getByRole("main");
    await expect(main.getByText("Alice", { exact: true })).toBeVisible();

    const navbarBox = page.getByRole("navigation").getByPlaceholder("Search users…");
    await waitUntilSubmitIsHandled(navbarBox);
    await navbarBox.fill("bob");
    await navbarBox.press("Enter");

    await expect(main.getByText("Bob", { exact: true })).toBeVisible();
    await expect(main.getByText("Alice", { exact: true })).toBeHidden();
    await expect(main.getByPlaceholder("Search users…")).toHaveValue("bob");

    await page.goBack();

    await expect(main.getByText("Alice", { exact: true })).toBeVisible();
    await expect(main.getByPlaceholder("Search users…")).toHaveValue("ali");
  });

  test("a search made before the page is ready shows its results", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerSearches(next);
    await page.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
    await page.goto("/en/search?q=ali");
    const main = page.getByRole("main");
    const box = main.getByPlaceholder("Search users…");

    await box.fill("bob");
    await box.press("Enter");

    await expect(main.getByText("Bob", { exact: true })).toBeVisible();
    await expect(box).toHaveValue("bob");
  });

  test("a navbar search made before the page is ready opens the search page with its results", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerSearches(next);
    await page.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
    await page.goto("/en/resource/about");
    const box = page.getByRole("navigation").getByPlaceholder("Search users…");

    await box.fill("bob");
    await box.press("Enter");

    await expect(page).toHaveURL(/\/en\/search\?q=bob$/);
    await expect(page.getByRole("main").getByText("Bob", { exact: true })).toBeVisible();
  });

  for (const recentSearches of [[], ["carol"]]) {
    test(`text typed after a click into the navbar box stays there and shows live results, with ${recentSearches.length} recent searches`, async ({
      unauthenticatedPage: page,
      next,
    }) => {
      answerSearches(next);
      const box = await openAboutWithRecentSearches(page, recentSearches);
      const list = page.getByRole("listbox");

      await box.click({ position: { x: 18, y: 18 } });
      await expect(list).toHaveCount(recentSearches.length);
      await expect(list.getByRole("option", { name: "carol", exact: true })).toHaveCount(
        recentSearches.length,
      );
      await page.keyboard.type("ali");

      await expect(list.getByRole("option", { name: "Alice" })).toBeVisible();
      await expect(box).toHaveValue("ali");
      await expect(box).toBeFocused();

      await page.keyboard.press("Escape");

      await expect(list).toBeHidden();
      await expect(box).toBeFocused();
    });
  }

  test("the navbar box reached with the keyboard shows live results", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerSearches(next);
    const box = await openAboutWithRecentSearches(page, ["carol"]);

    await page.getByRole("navigation").getByRole("link").first().focus();
    await page.keyboard.press("Tab");
    await expect(box).toBeFocused();
    await page.keyboard.type("ali");

    await expect(page.getByRole("option", { name: "Alice" })).toBeVisible();
    await expect(box).toHaveValue("ali");
  });

  test("a suggestion pressed with Ctrl opens in a new tab, leaves the list open and is not remembered", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    answerSearches(next);
    const box = await openAboutWithRecentSearches(page, ["bob", "carol"]);
    const recentSearches = page.getByRole("listbox", { name: "Recent" }).getByRole("option");
    const carol = page.getByRole("option", { name: "carol" });
    const allResults = page.getByRole("option", { name: "View all results" });

    await box.click();
    const carolTab = page.context().waitForEvent("page");
    await carol.click({ modifiers: ["ControlOrMeta"] });
    await expect(await carolTab).toHaveURL(/\/en\/search\?q=carol$/);
    await expect(carol).toBeVisible();
    await expect(box).toHaveValue("");

    await box.fill("ali");
    const resultsTab = page.context().waitForEvent("page");
    await allResults.click({ modifiers: ["ControlOrMeta"] });
    await expect(await resultsTab).toHaveURL(/\/en\/search\?q=ali$/);
    await expect(allResults).toBeVisible();
    await expect(box).toHaveValue("ali");

    await box.fill("");
    await expect(recentSearches).toHaveText(["bob", "carol"]);
  });

  test("the recent searches can be cleared with the keyboard", async ({
    unauthenticatedPage: page,
  }) => {
    const box = await openAboutWithRecentSearches(page, ["carol"]);
    const list = page.getByRole("listbox", { name: "Recent" });
    const clearAll = page.getByRole("button", { name: "Clear all" });
    await box.click();
    await expect(list).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(clearAll).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(list).toBeHidden();

    await box.click();
    await page.keyboard.press("Tab");
    await expect(clearAll).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(list).toBeHidden();
    await expect(box).toBeFocused();
  });

  test("a search from the box shows its results and leaves the box alone", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    const bobMayAnswer = Promise.withResolvers<void>();
    next.onFetch(
      answer(SearchUsersDocument, async ({ input }) => {
        if (input.query !== "bob") return { data: { searchUsers: mockFoundUsers([alice]) } };
        await bobMayAnswer.promise;
        return { data: { searchUsers: mockFoundUsers([bob]) } };
      }),
    );
    await page.goto("/en/search?q=ali");
    const main = page.getByRole("main");
    const box = main.getByPlaceholder("Search users…");
    await expect(main.getByText("Alice", { exact: true })).toBeVisible();

    await waitUntilSubmitIsHandled(box);
    await box.fill("bob");
    await box.press("Enter");
    await expect(main.locator('[data-slot="skeleton"]').first()).toBeVisible();
    await expect(main.getByText("Alice", { exact: true })).toBeHidden();
    await expect(main.getByRole("status")).toHaveText("Searching…");
    await box.pressSequentially("by");
    bobMayAnswer.resolve();

    await expect(main.getByText("Bob", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/search\?q=bob$/);
    await expect(box).toBeFocused();
    await expect(box).toHaveValue("bobby");
  });

  test("searching the same text again reads the results again", async ({
    unauthenticatedPage: page,
    next,
  }) => {
    let user = alice;
    next.onFetch(
      answer(SearchUsersDocument, () => ({ data: { searchUsers: mockFoundUsers([user]) } })),
    );
    await page.goto("/en/search?q=ali");
    const main = page.getByRole("main");
    await expect(main.getByText("Alice", { exact: true })).toBeVisible();

    user = { ...alice, displayName: "Alice Cooper" };
    const box = main.getByPlaceholder("Search users…");
    await waitUntilSubmitIsHandled(box);
    await box.fill("ali");
    const searchButton = main.getByRole("button", { name: "Search" });
    await searchButton.press("Enter");

    await expect(main.getByText("Alice Cooper", { exact: true })).toBeVisible();
    await expect(searchButton).toBeFocused();
  });

  test("the phone search fills the screen and opens the person found", async ({
    authenticatedPage: page,
    next,
  }) => {
    const viewport = { width: 390, height: 844 };
    await page.setViewportSize(viewport);
    answerFeed(next);
    answerProfile(next, { username: "alice", displayName: "Alice" });
    answerProfileGames(next);
    answerSearches(next);
    await page.goto("/en");
    const newGame = page.getByRole("link", { name: "New game", includeHidden: true });
    await expect(newGame).toBeVisible();

    await page.getByRole("button", { name: "Open search" }).click();
    const search = page.getByRole("dialog", { name: "Search" });
    await expect(search).toBeVisible();
    expect(await search.boundingBox()).toEqual({ x: 0, y: 0, ...viewport });
    expect(await isOnTop(newGame)).toBe(false);
    expect(
      await isOnTop(page.getByRole("link", { name: "Profile", exact: true, includeHidden: true })),
    ).toBe(false);

    await search.getByPlaceholder("Search users…").fill("ali");
    const person = search.getByRole("option", { name: "Alice" });
    await expect(person).toBeInViewport({ ratio: 1 });
    await person.click();

    await expect(page).toHaveURL(/\/en\/user\/alice$/);
    await expect(page.getByText("No games yet.")).toBeVisible();
    await expect(search).toBeHidden();
  });

  test("the phone search takes the focus and gives it back on Escape", async ({
    authenticatedPage: page,
    next,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    answerFeed(next);
    answerSearches(next);
    await page.goto("/en");
    await expect(page.getByRole("link", { name: "New game" })).toBeVisible();
    const openSearch = page.getByRole("button", { name: "Open search" });

    await openSearch.click();
    const search = page.getByRole("dialog", { name: "Search" });
    await expect(search.getByPlaceholder("Search users…")).toBeFocused();
    await page.keyboard.type("ali");
    await expect(search.getByRole("option", { name: "Alice" })).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(search).toBeHidden();
    await expect(openSearch).toBeFocused();

    await openSearch.click();
    await expect(search.getByPlaceholder("Search users…")).toHaveValue("");
  });
});
