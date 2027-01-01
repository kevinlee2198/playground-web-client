import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/membership/actions", () => ({
  revokeInviteLink: vi.fn(),
  shareInviteLink: vi.fn(),
}));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { toast } from "@/components/ui/toast";
import { revokeInviteLink, shareInviteLink } from "@/features/membership/actions";
import { ShareLink } from "@/features/membership/share-link";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

const GROUP = { groupId: "group-1" };
const writeText = vi.fn();

const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

beforeEach(() => {
  vi.resetAllMocks();
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openLink(of: React.ComponentProps<typeof ShareLink> = { place: GROUP }) {
  vi.mocked(shareInviteLink).mockResolvedValue({
    kind: "worked",
    data: {
      __typename: "ShareInviteLinkResponse",
      inviteLink: { id: "link-1" },
      token: MADE_UP_TOKEN,
    },
  });
  renderWithMessages(<ShareLink {...of} />);
  await press(of.team ? `Share the link of ${of.team}` : "Share link");
  return screen.findByRole("dialog", { name: "Share link" });
}

it("asks for the one link, and copies the address of its page", async () => {
  const dialog = await openLink();
  expect(dialog).toHaveTextContent("Anyone with this link can join for the next 30 days.");

  fireEvent.click(within(dialog).getByRole("button", { name: "Share" }));

  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(writeText).toHaveBeenCalledExactlyOnceWith(
    `Join us on Playground http://localhost:3000/en/join/${MADE_UP_TOKEN}`,
  );
  expect(shareInviteLink).toHaveBeenCalledExactlyOnceWith("alice", GROUP);
});

it("copies the address alone, also where the device can share", async () => {
  const share = vi.fn();
  vi.stubGlobal("navigator", { clipboard: { writeText }, share });
  const dialog = await openLink();

  fireEvent.click(within(dialog).getByRole("button", { name: "Copy link" }));

  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(writeText).toHaveBeenCalledExactlyOnceWith(
    `http://localhost:3000/en/join/${MADE_UP_TOKEN}`,
  );
  expect(share).not.toHaveBeenCalled();
});

it("says which team the link is for, in the dialog and in the shared text", async () => {
  const dialog = await openLink({ place: { teamId: "9" }, team: "Reds" });
  expect(shareInviteLink).toHaveBeenCalledExactlyOnceWith("alice", { teamId: "9" });
  expect(dialog).toHaveTextContent("Anyone with this link can join Reds for the next 30 days.");

  fireEvent.click(within(dialog).getByRole("button", { name: "Share" }));

  await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  expect(writeText.mock.lastCall![0]).toMatch(/^Join Reds on Playground http/);
});

it("opens nothing when the server gives no link", async () => {
  vi.mocked(shareInviteLink).mockResolvedValue({ kind: "failed" });
  renderWithMessages(<ShareLink place={GROUP} />);

  await press("Share link");

  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("ends the link only after the question, and closes", async () => {
  vi.mocked(revokeInviteLink).mockResolvedValue({
    kind: "worked",
    data: { __typename: "RevokeInviteLinkResponse" },
  });
  await openLink();

  await press("End this link");
  const question = await screen.findByRole("alertdialog", { name: "End this link?" });
  expect(question).toHaveTextContent("Nobody can join with it any more. People who joined stay.");
  expect(revokeInviteLink).not.toHaveBeenCalled();
  fireEvent.click(within(question).getByRole("button", { name: "End this link" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(revokeInviteLink).toHaveBeenCalledExactlyOnceWith("alice", "link-1");
});
