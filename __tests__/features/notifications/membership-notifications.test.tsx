import { fireEvent, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/membership/actions", () => ({
  acceptInvitation: vi.fn(),
  declineInvitation: vi.fn(),
}));
vi.mock("@/features/people/actions", () => ({
  approveFollowRequest: vi.fn(),
  declineFollowRequest: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/auth/current-user", () => ({
  useCurrentUser: () => ({ user: { username: "me" } }),
}));
vi.mock("@/components/ui/toast",() => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn() }),
  Link: ({ onNavigate: _, ...props }: ComponentProps<"a"> & { onNavigate?: () => void }) => (
    <a {...props} />
  ),
}));

import { toast } from "@/components/ui/toast";
import { acceptInvitation, declineInvitation } from "@/features/membership/actions";
import { NotificationItem } from "@/features/notifications/notification-item";
import type { NotificationEntryFragment } from "@/features/notifications/notification-item.generated";
import {
  AUTUMN_LEAGUE,
  mockInvitationNotification,
  TUESDAY_HOOPS,
} from "../../../tests/fixtures/mock-data/membership-notifications";
import { renderWithMessages } from "../../helpers/render-with-messages";

const readAgain = vi.fn();

beforeEach(() => vi.resetAllMocks());

function renderEntry(notification: NotificationEntryFragment) {
  const { container } = renderWithMessages(
    <NotificationItem notification={notification} isNew={false} readAgain={readAgain} />,
  );
  return container;
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it.each([
  ["by name", { inviter: { name: "Ada" } }, "Ada invited you to Tuesday Hoops"],
  ["across a block", { inviter: { name: null } }, "You were invited to Tuesday Hoops"],
  [
    "to something that is gone",
    { community: null, invitation: null },
    "Ada invited you to a group or a league",
  ],
])("an invitation %s has its sentence", (_case, overrides, sentence) => {
  expect(renderEntry(mockInvitationNotification(overrides))).toHaveTextContent(sentence);
});

it("joins from the entry, says so, and leads to the group", async () => {
  vi.mocked(acceptInvitation).mockResolvedValue({
    kind: "worked",
    data: { __typename: "AcceptInvitationResponse" },
  });
  renderEntry(mockInvitationNotification());
  expect(screen.queryByRole("link")).not.toBeInTheDocument();

  press("Join Tuesday Hoops");

  expect(await screen.findByText("You joined")).toBeInTheDocument();
  const link = screen.getByRole("link", { name: "Go to Tuesday Hoops" });
  expect(link).toHaveAttribute("href", "/group/group-1");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(acceptInvitation).toHaveBeenCalledExactlyOnceWith("me", "invitation-1");
});

it("declines from the entry, and leads nowhere", async () => {
  vi.mocked(declineInvitation).mockResolvedValue({
    kind: "worked",
    data: { __typename: "DeclineInvitationResponse" },
  });
  renderEntry(mockInvitationNotification());

  press("Decline Tuesday Hoops");

  expect(await screen.findByText("Declined")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(declineInvitation).toHaveBeenCalledExactlyOnceWith("me", "invitation-1");
});

it("reads the list again when the invitation is not open any more", async () => {
  vi.mocked(acceptInvitation).mockResolvedValue({
    kind: "refused",
    error: { __typename: "RefusedError", reference: "r-1" },
  });
  renderEntry(mockInvitationNotification());

  press("Join Tuesday Hoops");

  await waitFor(() => expect(readAgain).toHaveBeenCalledOnce());
  expect(toast.add).toHaveBeenCalledOnce();
});

it("an invitation that is not open says so, and still leads to the league", () => {
  renderEntry(
    mockInvitationNotification({
      community: { id: "7", kind: "LEAGUE", name: "Autumn League" },
      invitation: null,
    }),
  );

  expect(screen.getByText("Already answered or withdrawn")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to Autumn League" })).toHaveAttribute(
    "href",
    "/league/7",
  );
});

const entry = { id: "notif-1", isRead: true, createdDate: "2026-12-26T09:00:00.123456Z" };
const HAWKS = {
  id: "9",
  name: "Hawks",
  season: { league: { id: "7", name: "Autumn League" } },
};
const person = (name: string | null) => ({ name, user: name ? { username: name.toLowerCase() } : null });

const joined = (name: string | null, community: typeof TUESDAY_HOOPS | null = TUESDAY_HOOPS) =>
  ({ ...entry, __typename: "MemberJoinedNotification", community, person: { name } }) as const;
const removed = (community: { __typename: "Group" | "League" | "Organization"; id: string } | null) =>
  ({
    ...entry,
    __typename: "MemberRemovedNotification",
    community,
    communityName: "Autumn League",
  }) as const;
const nameTaken = (by: string | null, typedName: string | null) =>
  ({
    ...entry,
    __typename: "NameTakenNotification",
    community: AUTUMN_LEAGUE,
    member: typedName ? { typedName } : null,
    by: { name: by },
  }) as const;
const onTeam = (name: string | null, captain = false) =>
  ({
    ...entry,
    __typename: "TeamPlayerJoinedNotification",
    team: HAWKS,
    player: { captain, person: person(name) },
  }) as const;
const offTeam = (name: string | null) =>
  ({
    ...entry,
    __typename: "TeamPlayerLeftNotification",
    team: HAWKS,
    player: { person: person(name) },
  }) as const;

const PEOPLE = "/group/group-1?tab=people";
const LEAGUE_PEOPLE = "/league/7?tab=people";
const TEAM = "/league/7/team/9";

it.each<[string, string | null, NotificationEntryFragment]>([
  ["Ada joined Tuesday Hoops", PEOPLE, joined("Ada")],
  ["Somebody joined Tuesday Hoops", PEOPLE, joined(null)],
  ["Ada joined a group or a league", null, joined("Ada", null)],
  ["You were removed from Autumn League", "/league/7", removed({ __typename: "League", id: "7" })],
  ["You were removed from Autumn League", "/group/3", removed({ __typename: "Group", id: "3" })],
  ["You were removed from Autumn League", null, removed({ __typename: "Organization", id: "5" })],
  ["You were removed from Autumn League", null, removed(null)],
  ["Ada is Sam in Autumn League", LEAGUE_PEOPLE, nameTaken("Ada", "Sam")],
  ["Sam has an account now in Autumn League", LEAGUE_PEOPLE, nameTaken(null, "Sam")],
  ["Ada took a name in Autumn League", LEAGUE_PEOPLE, nameTaken("Ada", null)],
  ["Somebody took a name in Autumn League", LEAGUE_PEOPLE, nameTaken(null, null)],
  ["You are on Hawks in Autumn League now", TEAM, onTeam("Me")],
  ["You are on Hawks in Autumn League now, as captain", TEAM, onTeam("Me", true)],
  ["Ada is on Hawks in Autumn League now", TEAM, onTeam("Ada")],
  ["Ada is on Hawks in Autumn League now, as captain", TEAM, onTeam("Ada", true)],
  ["Somebody is on Hawks in Autumn League now", TEAM, onTeam(null)],
  ["Somebody is on a team now", null, { ...onTeam("Ada"), team: null, player: null }],
  ["You are no longer on Hawks in Autumn League", TEAM, offTeam("Me")],
  ["Ada is no longer on Hawks in Autumn League", TEAM, offTeam("Ada")],
  ["Somebody is no longer on Hawks in Autumn League", TEAM, offTeam(null)],
  ["Somebody is no longer on a team", null, { ...offTeam("Ada"), team: null, player: null }],
])("says “%s” and leads to %s", (sentence, href, notification) => {
  renderEntry(notification);

  expect(
    screen.getByText((_text, element) => element?.textContent === sentence, { selector: "span" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("link")?.getAttribute("href") ?? null).toBe(href);
});

it("an organization has no page to lead to", () => {
  renderEntry(
    mockInvitationNotification({
      community: { ...TUESDAY_HOOPS, kind: "ORGANIZATION" },
      invitation: null,
    }),
  );

  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
