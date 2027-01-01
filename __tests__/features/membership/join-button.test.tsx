import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/membership/actions", () => ({ joinByLink: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ signInWithKeycloak: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace }) }));

import { isArrivalExpected } from "@/components/playground/arrival";
import { toast } from "@/components/ui/toast";
import { joinByLink } from "@/features/membership/actions";
import { JoinButtons } from "@/features/membership/join-button";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

const buttons = () => screen.queryAllByRole("button").map(({ textContent }) => textContent);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function joined(team: { id: string } | null) {
  vi.mocked(joinByLink).mockResolvedValue({
    kind: "worked",
    data: { __typename: "JoinByLinkResponse", team },
  });
}

function show(offer: { canJoin: boolean; canBeCaptain: boolean }) {
  renderWithMessages(<JoinButtons token={MADE_UP_TOKEN} path="/league/7" {...offer} />);
}

beforeEach(() => {
  vi.resetAllMocks();
});

it("does not take a refused Join for a way to another page", async () => {
  const error = { __typename: "RefusedError" as const, reference: "reference-1" };
  vi.mocked(joinByLink).mockResolvedValue({ kind: "refused", error });
  show({ canJoin: true, canBeCaptain: false });
  press("Join");

  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.getByRole("button", { name: "Join" })).toBeEnabled());
  expect(isArrivalExpected()).toBe(false);
  expect(replace).not.toHaveBeenCalled();
});

it.each([
  ["Join as captain", true],
  ["Join", false],
])("%s leads to the page of the team", async (name, asCaptain) => {
  joined({ id: "9" });
  show({ canJoin: true, canBeCaptain: true });
  expect(buttons()).toEqual(["Join as captain", "Join"]);
  press(name);

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/league/7/team/9"));
  expect(joinByLink).toHaveBeenCalledExactlyOnceWith("alice", MADE_UP_TOKEN, asCaptain);
});

it("leads to the league itself when the link is the league's", async () => {
  joined(null);
  show({ canJoin: true, canBeCaptain: false });
  press("Join");

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/league/7"));
});

it("offers somebody who is on the team only to be its captain", () => {
  show({ canJoin: false, canBeCaptain: true });

  expect(buttons()).toEqual(["Join as captain"]);
});
