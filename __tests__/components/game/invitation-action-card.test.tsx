import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";
import { GameInvitationStatus } from "@/graphql/enums.generated";
import type { InvitationActionCardFragment } from "@/components/game/invitation-action-card.generated";

vi.mock("@/app/[locale]/game/invitation-actions", () => ({
  acceptGameInvitation: vi.fn(),
  declineGameInvitation: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import {
  acceptGameInvitation,
  declineGameInvitation,
} from "@/app/[locale]/game/invitation-actions";
import { InvitationActionCard } from "@/components/game/invitation-action-card";

const hiddenInviter = null as unknown as InvitationActionCardFragment["inviter"];

function renderCard(invitation: InvitationActionCardFragment, isTeamBased: boolean | null = false) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <InvitationActionCard invitation={invitation} isParticipant={false} isTeamBased={isTeamBased} />
    </NextIntlClientProvider>,
  );
}

describe("InvitationActionCard", () => {
  it("shows a pending invitation without Invited by when the inviter is hidden", () => {
    renderCard({ id: "i1", status: GameInvitationStatus.PENDING, inviter: hiddenInviter });

    expect(screen.getByText("You've been invited!")).toBeInTheDocument();
    expect(screen.queryByText(/Invited by/)).toBeNull();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
  });

  it("names the inviter when there is one", () => {
    renderCard({
      id: "i1",
      status: GameInvitationStatus.PENDING,
      inviter: { id: "1", displayName: "Olive" },
    });

    expect(screen.getByText("Invited by Olive")).toBeInTheDocument();
  });

  it.each([
    ["Accept", acceptGameInvitation],
    ["Decline", declineGameInvitation],
  ])("%s answers the invitation for the person the page shows", async (name, action) => {
    vi.mocked(action).mockResolvedValue({ kind: "failed" });
    renderCard({ id: "i1", status: GameInvitationStatus.PENDING, inviter: hiddenInviter });

    await act(async () => fireEvent.click(screen.getByRole("button", { name })));

    expect(action).toHaveBeenCalledExactlyOnceWith("alice", "i1");
  });

  it("does not tell an accepted invitee to join a game that offers no join action", () => {
    const { container } = renderCard(
      { id: "i1", status: GameInvitationStatus.ACCEPTED, inviter: hiddenInviter },
      null,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
