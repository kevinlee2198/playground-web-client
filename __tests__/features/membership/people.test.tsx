import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { readMembers as ReadMembers } from "@/features/membership/reads/read-members";
import {
  mockHiddenMember,
  mockMember,
  mockMembers,
  mockTypedName,
} from "../../../tests/fixtures/mock-data/members";
import { stubIntersectionObserver } from "../../helpers/intersection-observer";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { readMembers } = vi.hoisted(() => ({ readMembers: vi.fn<typeof ReadMembers>() }));

vi.mock("@/features/membership/reads/read-members", () => ({ readMembers }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { People } from "@/features/membership/people";

const GROUP = { groupId: "group-1" };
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
      of={{ leagueId: "7", seasonId: "71" }}
      firstPage={mockMembers([
        mockMember({ name: "Ada", role: "ADMIN" }),
        mockMember({
          name: "Ben",
          role: "SCOREKEEPER",
          teams: [
            { id: "1", name: "Reds" },
            { id: "2", name: "Owls" },
          ],
        }),
        mockTypedName("Sam", { teams: [{ id: "1", name: "Reds" }] }),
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
  renderWithMessages(<People of={GROUP} firstPage={mockMembers([mockMember()], "cursor-20")} />);

  await triggers.intersect();

  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(readMembers).toHaveBeenCalledExactlyOnceWith({ ...GROUP, after: "cursor-20" });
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
