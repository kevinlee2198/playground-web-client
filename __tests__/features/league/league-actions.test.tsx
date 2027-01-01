import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("@/features/membership/actions", () => ({ leaveCommunity: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
}));

import { LeagueActions } from "@/features/league/league-actions";
import { leaveCommunity } from "@/features/membership/actions";
import { renderWithMessages } from "../../helpers/render-with-messages";

const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

async function askToLeave(canLeave: boolean) {
  renderWithMessages(<LeagueActions leagueId="7" canLeave={canLeave} />);
  await press("More options");
  fireEvent.click(await screen.findByRole("menuitem", { name: "Leave the league" }));
  return screen.findByRole("alertdialog");
}

beforeEach(() => {
  vi.resetAllMocks();
});

it("leaves the league after saying what happens to teams and games", async () => {
  vi.mocked(leaveCommunity).mockResolvedValue({
    kind: "worked",
    data: { __typename: "LeaveCommunityResponse" },
  });

  expect(await askToLeave(true)).toHaveTextContent(
    "You are taken off your teams and out of the league's coming games.",
  );
  await press("Leave the league");

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/games?tab=groups"));
  expect(leaveCommunity).toHaveBeenCalledExactlyOnceWith("alice", { leagueId: "7" });
});

it("leads the only organizer to the people instead", async () => {
  expect(await askToLeave(false)).toHaveAccessibleName("Make somebody else an organizer first");
  await press("Show the people");

  expect(push).toHaveBeenCalledExactlyOnceWith("/league/7?tab=people");
  expect(leaveCommunity).not.toHaveBeenCalled();
});
