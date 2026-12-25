import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { found, foundPeople, type SearchAnswer } from "../../helpers/found-users";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readSearchUsers } = vi.hoisted(() => ({ readSearchUsers: vi.fn() }));

vi.mock("@/app/api/read/search-users/read-search-users", () => ({ readSearchUsers }));

import { PeopleSearch } from "@/components/search/people-search";
import { useSearchResults } from "@/hooks/use-search-results";

function Search() {
  const [text, setText] = useState("");
  const search = useSearchResults(text, 10);
  return (
    <PeopleSearch
      text={text}
      search={search}
      renderPerson={(user) => <p>{user.displayName}</p>}
    >
      <input value={text} onChange={(event) => setText(event.target.value)} />
    </PeopleSearch>
  );
}

function type(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
}

function liveText() {
  return document.querySelector("[aria-live=polite]")?.textContent;
}

beforeEach(() => {
  renderWithMessages(<Search />);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("says it is searching in a status that was there, empty, before the search started, and empties it after", async () => {
  const answer = Promise.withResolvers<SearchAnswer>();
  readSearchUsers.mockReturnValue(answer.promise);
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();

  type("al");

  await waitFor(() => expect(status).toHaveTextContent("Searching…"));
  expect(screen.getByRole("status")).toBe(status);
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();

  await act(async () => answer.resolve(found("alice", "Alice")));
  expect(screen.getByText("Alice")).toBeInTheDocument();
  expect(status).toBeEmptyDOMElement();
});

it("stops saying that it is searching at once when the box is emptied", async () => {
  readSearchUsers.mockReturnValue(new Promise(() => {}));
  type("al");
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Searching…"));

  type("");

  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("names the list of people, and says that they arrived", async () => {
  readSearchUsers.mockResolvedValue(found("alice", "Alice"));

  type("al");

  expect(await screen.findByRole("list", { name: "Results" })).toHaveTextContent("Alice");
  expect(liveText()).toBe("Results");
});

it("drops the people at once when the box is emptied", async () => {
  readSearchUsers.mockResolvedValue(found("alice", "Alice"));
  type("al");
  await screen.findByText("Alice");

  type("");

  expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});

it("says that a search failed", async () => {
  readSearchUsers.mockResolvedValue({ kind: "failed" });

  type("al");

  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});

it("says that nobody was found, but not while typing", async () => {
  readSearchUsers.mockResolvedValue(foundPeople());

  type("al");

  expect(await screen.findByText("No users found")).toBeInTheDocument();
  expect(liveText()).toBe("No users found");

  type("ali");

  expect(screen.queryByText("No users found")).not.toBeInTheDocument();
});
