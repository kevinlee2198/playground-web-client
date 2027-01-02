import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { readMembers as ReadMembers } from "@/features/membership/reads/read-members";
import {
  mockHiddenMember,
  mockMember,
  mockMembers,
  mockTypedName,
} from "../../../tests/fixtures/mock-data/members";
import { toast } from "@/components/ui/toast";
import { found } from "../../helpers/found-users";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readMembers, readSearchUsers } = vi.hoisted(() => ({
  readMembers: vi.fn<typeof ReadMembers>(),
  readSearchUsers: vi.fn(),
}));

vi.mock("@/features/membership/reads/read-members", () => ({ readMembers }));
vi.mock("@/features/search/reads/read-search-users", () => ({ readSearchUsers }));
vi.mock("@/features/membership/actions", () => ({
  addMember: vi.fn(),
  changeMemberRole: vi.fn(),
  inviteMembers: vi.fn(),
  removeMember: vi.fn(),
  renameMember: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import {
  addMember,
  changeMemberRole,
  inviteMembers,
  removeMember,
  renameMember,
} from "@/features/membership/actions";
import { People as RealPeople, type PeopleProps } from "@/features/membership/people";

function People(props: Pick<PeopleProps, "of" | "firstPage"> & Partial<PeopleProps>) {
  return (
    <RealPeople
      headingId="group-name"
      viewerMemberId="member-viewer"
      canInvite={false}
      canAddMember={false}
      {...props}
    />
  );
}

const GROUP = { groupId: "group-1" };
const LEAGUE = { leagueId: "7", seasonId: "71" };
let triggers: ReturnType<typeof stubIntersectionObserver>;

const rows = () => within(screen.getByRole("list", { name: "People" })).queryAllByRole("listitem");
const field = () => screen.getByRole("searchbox", { name: "Find by name" });
const loaded = (...[members, endCursor]: Parameters<typeof mockMembers>) =>
  ({ kind: "loaded", data: mockMembers(members, endCursor) }) as const;

beforeEach(() => {
  triggers = stubIntersectionObserver();
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("says who runs it, who keeps the score, who has no account, and who plays where", () => {
  renderWithMessages(
    <People
      of={LEAGUE}
      firstPage={mockMembers([
        mockMember({ name: "Ada", role: "ADMIN" }),
        mockMember({
          name: "Ben",
          role: "SCOREKEEPER",
          teams: [{ name: "Reds" }, { name: "Owls" }],
        }),
        mockTypedName("Sam", { teams: [{ name: "Reds" }] }),
        mockMember({ name: "Cleo", teams: [] }),
      ])}
    />,
  );

  const [ada, ben, sam, cleo] = rows();
  expect(ada).toHaveTextContent(/AdaOrganizer$/);
  expect(ben).toHaveTextContent(/BenReds · OwlsScorekeeper$/);
  expect(sam).toHaveTextContent(/^SamNo account · Reds$/);
  expect(cleo).toHaveTextContent(/Cleo$/);
  expect(within(ada).getByRole("link", { name: "Ada" })).toHaveAttribute("href", "/user/ada");
});

it("calls somebody whose name is not shown an athlete, without a link and without a reason", () => {
  renderWithMessages(<People of={GROUP} firstPage={mockMembers([mockHiddenMember()])} />);

  expect(rows()[0]).toHaveTextContent(/^Athlete$/);
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

it("adds the next people when the end of the list comes into view", async () => {
  readMembers.mockResolvedValue(loaded([mockMember({ name: "Ben" })]));
  renderWithMessages(<People of={GROUP} firstPage={mockMembers([mockMember()], "cursor-100")} />);

  await triggers.intersect();

  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(readMembers).toHaveBeenCalledExactlyOnceWith({ ...GROUP, first: 100, after: "cursor-100" });
});

it("asks the server for the names that hold what was typed, and comes back to everybody", async () => {
  readMembers.mockResolvedValue(loaded([mockMember({ name: "Zoe" })]));
  renderWithMessages(<People of={GROUP} firstPage={mockMembers([mockMember()], "cursor-20")} />);

  fireEvent.change(field(), { target: { value: " zo " } });

  await waitFor(() => expect(rows().map((row) => row.textContent)).toEqual([expect.stringMatching("Zoe")]));
  expect(readMembers).toHaveBeenCalledExactlyOnceWith(
    { ...GROUP, nameContains: "zo", first: 100 },
    expect.any(AbortSignal),
  );

  fireEvent.change(field(), { target: { value: "" } });
  expect(rows()[0]).toHaveTextContent("Ada");
});

it("says that nobody has the name only once the server has answered", async () => {
  const answered = Promise.withResolvers<Awaited<ReturnType<typeof ReadMembers>>>();
  readMembers.mockReturnValue(answered.promise);
  renderWithMessages(<People of={GROUP} firstPage={mockMembers()} />);

  fireEvent.change(field(), { target: { value: "xy" } });
  await waitFor(() => expect(readMembers).toHaveBeenCalled());
  expect(screen.queryByText("No results found")).not.toBeInTheDocument();

  await act(async () => answered.resolve(loaded([])));
  expect(screen.getByText("No results found")).toBeInTheDocument();
});

it("offers another try when the search fails", async () => {
  readMembers.mockResolvedValueOnce({ kind: "failed" });
  readMembers.mockResolvedValueOnce(loaded([mockMember({ name: "Zoe" })]));
  renderWithMessages(<People of={GROUP} firstPage={mockMembers()} />);

  fireEvent.change(field(), { target: { value: "zo" } });
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  await waitFor(() => expect(rows()[0]).toHaveTextContent("Zoe"));
});

it("searches again when the page has been read again", async () => {
  readMembers.mockResolvedValue(loaded([mockMember({ name: "Zoe" })]));
  const { rerender } = renderWithMessages(<People of={GROUP} firstPage={mockMembers()} />);
  fireEvent.change(field(), { target: { value: "zo" } });
  await waitFor(() => expect(rows()[0]).toHaveTextContent("Zoe"));

  readMembers.mockResolvedValue(loaded([mockMember({ name: "Zoe", role: "ADMIN" })]));
  rerender(<People of={GROUP} firstPage={mockMembers()} />);

  await waitFor(() => expect(rows()[0]).toHaveTextContent("Organizer"));
});

const ALL = { canUpdate: true, canRemove: true, canChangeRole: true };
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

async function openMenuOf(name: string) {
  await press(`Options for ${name}`);
  return (await screen.findAllByRole("menuitem")).map((item) => item.textContent);
}

async function choose(name: string, item: string) {
  await openMenuOf(name);
  fireEvent.click(screen.getByRole("menuitem", { name: item }));
}

it("offers nothing to somebody who may change nobody", () => {
  renderWithMessages(<People of={GROUP} firstPage={mockMembers()} />);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it.each([
  ["in a group, without a scorekeeper", GROUP, "MEMBER" as const, ["Make organizer"]],
  ["in a league", LEAGUE, "MEMBER" as const, ["Make organizer", "Make scorekeeper"]],
  ["for a scorekeeper", LEAGUE, "SCOREKEEPER" as const, ["Make organizer", "Make member"]],
])("offers the other roles %s", async (_where, of, role, items) => {
  const member = mockMember({ role, canChangeRole: true });
  renderWithMessages(<People of={of} firstPage={mockMembers([member])} />);

  expect(await openMenuOf("Ada")).toEqual(items);
});

it("offers what the server allows for a typed name: another name, and removing", async () => {
  const sam = mockTypedName("Sam", { canUpdate: true, canRemove: true });
  renderWithMessages(<People of={LEAGUE} firstPage={mockMembers([sam])} />);

  expect(await openMenuOf("Sam")).toEqual(["Change the name", "Remove"]);
});

it("makes somebody a scorekeeper with one press", async () => {
  vi.mocked(changeMemberRole).mockResolvedValue({
    kind: "worked",
    data: { __typename: "ChangeMemberRoleResponse" },
  });
  renderWithMessages(<People of={LEAGUE} firstPage={mockMembers([mockMember(ALL)])} />);

  await choose("Ada", "Make scorekeeper");

  await waitFor(() =>
    expect(changeMemberRole).toHaveBeenCalledExactlyOnceWith("alice", "member-ada", "SCOREKEEPER"),
  );
});

it("opens no other menu while a role is being saved, and keeps the focus", async () => {
  const saved = Promise.withResolvers<Awaited<ReturnType<typeof changeMemberRole>>>();
  vi.mocked(changeMemberRole).mockReturnValue(saved.promise);
  const members = [mockMember(ALL), mockMember({ name: "Ben", ...ALL })];
  renderWithMessages(<People of={GROUP} firstPage={mockMembers(members)} />);

  await choose("Ada", "Make organizer");

  const [ada, ben] = screen.getAllByRole("button", { name: /^Options for/ });
  await waitFor(() => expect(ben).toHaveAttribute("aria-disabled", "true"));
  await waitFor(() => expect(ada).toHaveFocus());

  await act(async () =>
    saved.resolve({ kind: "worked", data: { __typename: "ChangeMemberRoleResponse" } }),
  );
  expect(ben).not.toHaveAttribute("aria-disabled", "true");
  expect(ada).toHaveFocus();
});

it.each([
  [GROUP, "They are taken out of its coming games, with the people they brought."],
  [LEAGUE, "They are taken off their teams and out of the league's coming games."],
])("removes somebody only after the question, from %o", async (of, description) => {
  vi.mocked(removeMember).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RemoveMemberResponse" },
  });
  renderWithMessages(<People of={of} firstPage={mockMembers([mockMember(ALL)])} />);

  await choose("Ada", "Remove");
  const question = await screen.findByRole("alertdialog", { name: "Remove Ada?" });
  expect(question).toHaveTextContent(description);
  expect(removeMember).not.toHaveBeenCalled();
  fireEvent.click(within(question).getByRole("button", { name: "Remove" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  expect(removeMember).toHaveBeenCalledExactlyOnceWith("alice", "member-ada");
});

it("adds a name, keeps it after a failure, and sends the same request again", async () => {
  vi.mocked(addMember).mockResolvedValueOnce({ kind: "failed" });
  vi.mocked(addMember).mockResolvedValueOnce({
    kind: "worked",
    data: { __typename: "AddMemberResponse" },
  });
  renderWithMessages(<People of={LEAGUE} canAddMember firstPage={mockMembers()} />);

  await press("Add a name");
  const name = await screen.findByRole("textbox", { name: /^Name/ });
  expect(name).toHaveAttribute("autocomplete", "off");
  fireEvent.change(name, { target: { value: " Sam " } });
  await press("Add a name");
  await waitFor(() => expect(addMember).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("button", { name: "Add a name" })).toBeEnabled());
  expect(name).toHaveValue(" Sam ");
  await press("Add a name");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const [[, first], [, second]] = vi.mocked(addMember).mock.calls;
  expect(first).toEqual({
    in: { leagueId: "7" },
    name: "Sam",
    requestId: expect.stringMatching(/./),
  });
  expect(second).toEqual(first);
});

it("changes a typed name, and says at the field when the server does not take it", async () => {
  vi.mocked(renameMember).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "r-1" },
  });
  const sam = mockTypedName("Sam", { canUpdate: true });
  renderWithMessages(<People of={GROUP} firstPage={mockMembers([sam])} />);

  await choose("Sam", "Change the name");
  const name = await screen.findByRole("textbox", { name: /^Name/ });
  expect(name).toHaveValue("Sam");
  fireEvent.change(name, { target: { value: "Samuel" } });
  await press("Save");

  await waitFor(() => expect(name).toHaveAccessibleDescription("Check the name."));
  expect(renameMember).toHaveBeenCalledExactlyOnceWith("alice", "member-sam", "Samuel");
});

it("has no limit of its own for a person's name", async () => {
  vi.mocked(addMember).mockResolvedValue({
    kind: "worked",
    data: { __typename: "AddMemberResponse" },
  });
  vi.mocked(renameMember).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RenameMemberResponse" },
  });
  const long = "a".repeat(61);
  const sam = mockTypedName("Sam", { canUpdate: true });
  renderWithMessages(<People of={LEAGUE} canAddMember firstPage={mockMembers([sam])} />);

  await press("Add a name");
  fireEvent.change(await screen.findByRole("textbox", { name: /^Name/ }), {
    target: { value: long },
  });
  await press("Add a name");
  await waitFor(() => expect(addMember).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

  await choose("Sam", "Change the name");
  fireEvent.change(await screen.findByRole("textbox", { name: /^Name/ }), {
    target: { value: long },
  });
  await press("Save");
  await waitFor(() =>
    expect(renameMember).toHaveBeenCalledExactlyOnceWith("alice", "member-sam", long),
  );
});

async function inviteNamed(...names: string[]) {
  renderWithMessages(<People of={GROUP} canInvite firstPage={mockMembers()} />);
  await press("Invite");
  const box = await screen.findByRole("textbox", { name: "Search users to invite…" });
  for (const name of names) {
    readSearchUsers.mockResolvedValue(found(name.toLowerCase(), name));
    fireEvent.change(box, { target: { value: name } });
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
  }
  await press("Send Invitations");
}

it("invites the chosen people, says so, and closes", async () => {
  vi.mocked(inviteMembers).mockResolvedValue({
    kind: "worked",
    data: { __typename: "InviteMembersResponse", notInvited: [] },
  });
  await inviteNamed("Bob");

  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(inviteMembers).toHaveBeenCalledExactlyOnceWith("alice", GROUP, ["bob"]);
  expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: "Invited", type: "success" });
});

it("names those who were not invited, without a reason, and stays open", async () => {
  vi.mocked(inviteMembers).mockResolvedValue({
    kind: "worked",
    data: { __typename: "InviteMembersResponse", notInvited: ["bob"] },
  });
  await inviteNamed("Bob", "Cleo");

  expect(await screen.findByText("Not invited: Bob")).toBeInTheDocument();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(toast.add).not.toHaveBeenCalled();
});

it("says how many can be invited at once, and keeps the chosen people", async () => {
  vi.mocked(inviteMembers).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "r-1" },
  });
  await inviteNamed("Bob");

  expect(
    await screen.findByText("You can choose up to 60 people at once."),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Remove Bob" })).toBeInTheDocument();
});
