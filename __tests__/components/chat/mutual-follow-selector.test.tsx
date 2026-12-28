import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MutualFollowsQuery } from "@/app/api/read/mutual-follows/mutual-follows.generated";
import type { UserSearchResultFragment } from "@/components/search/user-search-result.generated";
import type { UserRefFragment } from "@/graphql/user.generated";
import type { ReadResult } from "@/lib/graphql/read-for";
import { foundPeople, type SearchAnswer } from "../../helpers/found-users";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readMutualFollows, readSearchUsers, followUser } = vi.hoisted(() => ({
  readMutualFollows: vi.fn(),
  readSearchUsers: vi.fn(),
  followUser: vi.fn(),
}));

vi.mock("@/app/api/read/mutual-follows/read-mutual-follows", () => ({ readMutualFollows }));
vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/components/profile/actions", () => ({ followUser }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn(), close: vi.fn() } }));

import { type ChosenPerson, MutualFollowSelector } from "@/components/chat/mutual-follow-selector";

type MutualFollowsAnswer = ReadResult<MutualFollowsQuery["mutualFollows"]>;

const NOBODY = "No mutual follows yet";
const NOT_MUTUAL = "Mutual follow required to send messages";

function person(id: string, displayName: string): UserRefFragment {
  return { id, displayName, username: id, profilePicture: null };
}

const anna = person("anna", "Anna Banks");
const ben = person("ben", "Ben Cole");
const zed: UserSearchResultFragment = {
  id: "zed",
  username: "zed",
  firstName: null,
  lastName: null,
  displayName: "Zed Quill",
  viewerFollowsUser: true,
  userFollowsViewer: true,
  viewerSentFollowRequest: null,
  canSendMessage: true,
};

function mutualFollows(people: UserRefFragment[], endCursor: string | null = null) {
  return {
    kind: "loaded",
    data: {
      edges: people.map((node) => ({ node })),
      pageInfo: { hasNextPage: endCursor !== null, endCursor },
    },
  } satisfies MutualFollowsAnswer;
}

function Selector({
  memberUserIds,
  chosenBefore = [],
}: {
  memberUserIds?: string[];
  chosenBefore?: ChosenPerson[];
}) {
  const [chosen, setChosen] = useState(chosenBefore);
  return (
    <MutualFollowSelector
      chosen={chosen}
      onChosenChange={setChosen}
      memberUserIds={memberUserIds}
    />
  );
}

function searchBox() {
  return screen.getByRole("textbox", { name: "Search people…" });
}

function search(text: string) {
  fireEvent.change(searchBox(), { target: { value: text } });
}

beforeEach(() => {
  readMutualFollows.mockResolvedValue(mutualFollows([anna, ben]));
  readSearchUsers.mockResolvedValue(foundPeople(zed));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("offers the search while the mutual follows load, and says that they load", async () => {
  const answer = Promise.withResolvers<MutualFollowsAnswer>();
  readMutualFollows.mockReturnValue(answer.promise);
  renderWithMessages(<Selector />);

  expect(searchBox()).toBeInTheDocument();
  expect(screen.getByText("Loading…")).toBeInTheDocument();
  expect(screen.queryByText(NOBODY)).not.toBeInTheDocument();

  await act(async () => answer.resolve(mutualFollows([anna])));

  expect(screen.getByRole("checkbox", { name: /Anna Banks/ })).toBeInTheDocument();
  expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
});

it("says that there are no mutual follows, and still offers the search", async () => {
  readMutualFollows.mockResolvedValue(mutualFollows([]));
  renderWithMessages(<Selector />);

  expect(await screen.findByText(NOBODY)).toBeInTheDocument();
  expect(searchBox()).toBeInTheDocument();
});

it.each([
  { kind: "failed", text: "Something went wrong" },
  { kind: "signIn", text: "Sign in, then try again." },
] as const)(
  "says that the list couldn't load, not that there is nobody: $kind",
  async ({ kind, text }) => {
    readMutualFollows.mockResolvedValueOnce({ kind });
    renderWithMessages(<Selector />);

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.queryByText(NOBODY)).not.toBeInTheDocument();
    expect(searchBox()).toBeInTheDocument();

    const retry = screen.getByRole("button", { name: "Try again" });
    retry.focus();
    fireEvent.click(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");

    expect(await screen.findByText("Anna Banks")).toBeInTheDocument();
    expect(retry).not.toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
  },
);

it("goes on past the first page", async () => {
  readMutualFollows.mockResolvedValueOnce(mutualFollows([anna], "after-anna"));
  const { intersect } = stubIntersectionObserver();
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");
  readMutualFollows.mockResolvedValueOnce(mutualFollows([ben]));

  await intersect();

  expect(await screen.findByText("Ben Cole")).toBeInTheDocument();
  expect(screen.getByText("Anna Banks")).toBeInTheDocument();
  expect(readMutualFollows).toHaveBeenCalledTimes(2);
  expect(readMutualFollows).toHaveBeenLastCalledWith({ after: "after-anna" });
});

it("offers a mutual follow found by the search, who is not in the loaded list", async () => {
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");

  search("zed");
  fireEvent.click(await screen.findByRole("checkbox", { name: /Zed Quill/ }));

  expect(readSearchUsers).toHaveBeenCalledWith(
    { input: { query: "zed" }, first: 20 },
    expect.any(AbortSignal),
  );
  expect(screen.queryByText("Anna Banks")).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: /Zed Quill/ })).toBeChecked();
});

it("asks the server also when somebody in the loaded list matches", async () => {
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");

  search("ann");

  expect(await screen.findByText("Zed Quill")).toBeInTheDocument();
  expect(screen.queryByText("Anna Banks")).not.toBeInTheDocument();
});

it("shows the mutual follows again, not the people found, once the box is emptied", async () => {
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");
  search("zed");
  await screen.findByText("Zed Quill");

  search("");

  expect(await screen.findByText("Anna Banks")).toBeInTheDocument();
  expect(screen.queryByText("Zed Quill")).not.toBeInTheDocument();
});

it("keeps naming who was found and chosen, and lets them be taken out again", async () => {
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");
  search("zed");
  fireEvent.click(await screen.findByRole("checkbox", { name: /Zed Quill/ }));
  search("");
  fireEvent.click(await screen.findByRole("checkbox", { name: /Anna Banks/ }));
  expect(screen.getByText("2 people selected")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Remove Zed Quill" }));

  expect(screen.queryByText("Zed Quill")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove Anna Banks" })).toBeInTheDocument();
  expect(searchBox()).toHaveFocus();

  fireEvent.click(screen.getByRole("checkbox", { name: /Anna Banks/ }));

  expect(screen.queryByRole("button", { name: "Remove Anna Banks" })).not.toBeInTheDocument();
  expect(screen.getByText("0 people selected")).toBeInTheDocument();
});

it("takes no more than 100 people, says so, and lets one be swapped for another", async () => {
  const ninetyNine = Array.from({ length: 99 }, (_, i) => person(`p${i}`, `Person ${i}`));
  renderWithMessages(<Selector chosenBefore={ninetyNine} />);
  const offered = (name: string) => screen.getByRole("checkbox", { name: new RegExp(name) });
  await screen.findByText("Anna Banks");
  expect(screen.queryByText(/up to/)).not.toBeInTheDocument();

  fireEvent.click(offered("Anna Banks"));

  expect(screen.getByText("You can choose up to 100 people at once.")).toBeInTheDocument();
  expect(offered("Ben Cole")).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(offered("Ben Cole"));
  expect(screen.getByText("100 people selected")).toBeInTheDocument();

  fireEvent.click(offered("Anna Banks"));
  fireEvent.click(offered("Ben Cole"));

  expect(offered("Anna Banks")).not.toBeChecked();
  expect(offered("Ben Cole")).toBeChecked();
});

it("shows people already in the chat as members", async () => {
  renderWithMessages(<Selector memberUserIds={[ben.id, zed.id]} />);

  const row = (await screen.findByText("Ben Cole")).closest("li")!;
  expect(within(row).getByText("Member")).toBeInTheDocument();
  expect(within(row).queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: /Anna Banks/ })).toBeInTheDocument();

  search("zed");

  await screen.findByText("Zed Quill");
  expect(screen.getByText("Member")).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});

it.each([
  { viewerFollowsUser: true, userFollowsViewer: true },
  { viewerFollowsUser: true, userFollowsViewer: false },
  { viewerFollowsUser: null, userFollowsViewer: null },
])("offers to follow, not to choose, somebody the server says cannot be written to: $viewerFollowsUser, $userFollowsViewer", async (follows) => {
  readSearchUsers.mockResolvedValue(foundPeople({ ...zed, ...follows, canSendMessage: false }));
  renderWithMessages(<Selector />);

  search("zed");

  expect(await screen.findByText(NOT_MUTUAL)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /ollow Zed Quill/ })).toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { name: /Zed Quill/ })).not.toBeInTheDocument();
});

it("lets somebody the server says can be written to be chosen, whatever the follows", async () => {
  readSearchUsers.mockResolvedValue(
    foundPeople({ ...zed, viewerFollowsUser: false, userFollowsViewer: false }),
  );
  renderWithMessages(<Selector />);

  search("zed");

  expect(await screen.findByRole("checkbox", { name: /Zed Quill/ })).toBeInTheDocument();
  expect(screen.queryByText(NOT_MUTUAL)).not.toBeInTheDocument();
});

it("shows a follow request that was already sent", async () => {
  readSearchUsers.mockResolvedValue(
    foundPeople({
      ...zed,
      viewerFollowsUser: false,
      userFollowsViewer: false,
      viewerSentFollowRequest: { id: "request" },
      canSendMessage: false,
    }),
  );
  renderWithMessages(<Selector />);

  search("zed");

  expect(await screen.findByText("Requested")).toBeInTheDocument();
});

it("lets a person be chosen once both follow each other", async () => {
  readSearchUsers.mockResolvedValueOnce(
    foundPeople({ ...zed, viewerFollowsUser: false, canSendMessage: false }),
  );
  followUser.mockResolvedValue({ kind: "worked", data: { __typename: "FollowUserResponse" } });
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");
  search("zed");
  const follow = await screen.findByRole("button", { name: "Follow Zed Quill" });
  const answer = Promise.withResolvers<SearchAnswer>();
  readSearchUsers.mockReturnValueOnce(answer.promise);
  follow.focus();

  fireEvent.click(follow);

  await waitFor(() => expect(searchBox()).toHaveFocus());
  expect(searchBox()).toHaveValue("zed");
  await act(async () => answer.resolve(foundPeople(zed)));
  expect(screen.getByRole("checkbox", { name: /Zed Quill/ })).toBeInTheDocument();
  expect(screen.queryByText(NOT_MUTUAL)).not.toBeInTheDocument();

  readMutualFollows.mockResolvedValue(mutualFollows([person("zed", "Zed Quill"), anna]));
  search("");

  expect(await screen.findByRole("checkbox", { name: /Zed Quill/ })).toBeInTheDocument();
});

it("searches again when following somebody is refused", async () => {
  readSearchUsers.mockResolvedValueOnce(
    foundPeople({ ...zed, viewerFollowsUser: false, canSendMessage: false }),
  );
  followUser.mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "reference-1" },
  });
  renderWithMessages(<Selector />);
  await screen.findByText("Anna Banks");
  search("zed");
  const follow = await screen.findByRole("button", { name: "Follow Zed Quill" });
  readSearchUsers.mockResolvedValueOnce(foundPeople());

  fireEvent.click(follow);

  await waitFor(() => expect(follow).not.toBeInTheDocument());
  expect(searchBox()).toHaveFocus();
  expect(readSearchUsers).toHaveBeenCalledTimes(2);
});
