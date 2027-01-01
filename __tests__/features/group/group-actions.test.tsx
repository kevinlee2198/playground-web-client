import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("@/features/group/actions", () => ({
  renameGroup: vi.fn(),
  closeGroup: vi.fn(),
}));
vi.mock("@/features/membership/actions", () => ({ leaveCommunity: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ onNavigate: _onNavigate, ...props }: React.ComponentProps<"a"> & { onNavigate?: () => void }) => (
    <a {...props} />
  ),
  usePathname: () => "/group/group-1",
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(),
}));

import { closeGroup, renameGroup } from "@/features/group/actions";
import { GroupActions } from "@/features/group/group-actions";
import { leaveCommunity } from "@/features/membership/actions";
import { LatestParamsProvider } from "@/hooks/use-latest-params";
import { mockGroup } from "../../../tests/fixtures/mock-data/group-page";
import { renderWithMessages } from "../../helpers/render-with-messages";

const ORGANIZER = { canUpdate: true, canLeave: false };

const pushState = vi.spyOn(window.history, "pushState");

function ActionsOf(group: Parameters<typeof mockGroup>[0]) {
  return (
    <LatestParamsProvider>
      <GroupActions group={mockGroup(group)} />
    </LatestParamsProvider>
  );
}

async function openMenu(group: Parameters<typeof mockGroup>[0] = {}) {
  renderWithMessages(<ActionsOf {...group} />);
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  return (await screen.findAllByRole("menuitem")).map((item) => item.textContent);
}

async function choose(name: string, group?: Parameters<typeof mockGroup>[0]) {
  await openMenu(group);
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));
const nameField = () => screen.findByRole("textbox", { name: /^Name/ });

beforeEach(() => {
  vi.resetAllMocks();
});

it.each([
  ["a member only leaving", {}, ["Leave the group"]],
  [
    "the only organizer all of it",
    ORGANIZER,
    ["Plan a game", "Weekly game", "Rename", "Leave the group", "Close the group"],
  ],
  [
    "one of two organizers all of it",
    { canUpdate: true },
    ["Plan a game", "Weekly game", "Rename", "Leave the group", "Close the group"],
  ],
])("offers %s", async (_who, group, actions) => {
  expect(await openMenu(group)).toEqual(actions);
});

it("has no menu for somebody who can do nothing, as the organizer of a closed group", () => {
  renderWithMessages(<ActionsOf canLeave={false} />);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("plans a game in this group", async () => {
  await openMenu(ORGANIZER);

  expect(screen.getByRole("menuitem", { name: "Plan a game" })).toHaveAttribute(
    "href",
    "/game?group=group-1",
  );
});

it("renames the group and closes the dialog", async () => {
  vi.mocked(renameGroup).mockResolvedValue({
    kind: "worked",
    data: { __typename: "UpdateGroupResponse" },
  });
  await choose("Rename", ORGANIZER);
  const field = await nameField();
  expect(field).toHaveValue("Tuesday Hoops");
  fireEvent.change(field, { target: { value: " Wednesday Hoops " } });
  await press("Save");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(renameGroup).toHaveBeenCalledExactlyOnceWith("alice", "group-1", "Wednesday Hoops");
});

it("sends nothing when the name is the same", async () => {
  await choose("Rename", ORGANIZER);
  await nameField();
  await press("Save");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(renameGroup).not.toHaveBeenCalled();
});

it("asks for a name at the field, and keeps the dialog open after a failure", async () => {
  vi.mocked(renameGroup).mockResolvedValue({ kind: "failed" });
  await choose("Rename", ORGANIZER);
  const field = await nameField();
  fireEvent.change(field, { target: { value: " " } });
  await press("Save");
  await waitFor(() => expect(field).toHaveAccessibleDescription("Required"));
  expect(renameGroup).not.toHaveBeenCalled();

  fireEvent.change(field, { target: { value: "Friends" } });
  await press("Save");
  await waitFor(() => expect(renameGroup).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  expect(field).toHaveValue("Friends");
});

it("closes the group only after the question", async () => {
  vi.mocked(closeGroup).mockResolvedValue({
    kind: "worked",
    data: { __typename: "ArchiveGroupResponse" },
  });
  await choose("Close the group", ORGANIZER);
  const question = await screen.findByRole("alertdialog", { name: "Close this group?" });
  expect(question).toHaveTextContent("Coming games are cancelled. Played games stay.");
  expect(closeGroup).not.toHaveBeenCalled();
  await press("Close the group");

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(closeGroup).toHaveBeenCalledExactlyOnceWith("alice", "group-1");
  expect(push).not.toHaveBeenCalled();
});

it("takes the question away when the group turns out to be closed already", async () => {
  const { rerender } = renderWithMessages(<ActionsOf {...ORGANIZER} />);
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Close the group" }));
  await screen.findByRole("alertdialog");

  rerender(<ActionsOf canUpdate={false} canLeave={false} />);

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});

it("leaves the group only after the question, and goes back to the groups", async () => {
  vi.mocked(leaveCommunity).mockResolvedValue({
    kind: "worked",
    data: { __typename: "LeaveCommunityResponse" },
  });
  await choose("Leave the group");
  await screen.findByRole("alertdialog", { name: "Leave this group?" });
  expect(leaveCommunity).not.toHaveBeenCalled();
  await press("Leave the group");

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/games?tab=groups"));
  expect(leaveCommunity).toHaveBeenCalledExactlyOnceWith("alice", { groupId: "group-1" });
});

it("leads the only organizer to the people instead of leaving", async () => {
  await choose("Leave the group", ORGANIZER);
  await screen.findByRole("alertdialog", {
    name: "Make somebody else an organizer first, or close the group",
  });
  await press("Show the people");

  expect(pushState).toHaveBeenCalledExactlyOnceWith(null, "", "?tab=people");
  expect(leaveCommunity).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
});
