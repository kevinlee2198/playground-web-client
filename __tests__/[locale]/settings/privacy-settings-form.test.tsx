import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";

vi.mock("@/app/[locale]/settings/actions", () => ({ updatePreferences: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { updatePreferences } from "@/app/[locale]/settings/actions";
import { PrivacySettingsForm } from "@/app/[locale]/settings/privacy/privacy-settings-form";
import { toast } from "@/components/ui/toast";
import type { ProfileVisibility } from "@/graphql/enums.generated";
import { pickOption } from "../../helpers/pick-option";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Saved = Awaited<ReturnType<typeof updatePreferences>>;

const REFUSED = "That's no longer possible. This page now shows the latest.";
const FAILED = "Something went wrong. Try again.";

const worked: Saved = { kind: "worked", data: { __typename: "UpdateUserPreferencesResponse" } };
const refused: Saved = {
  kind: "refused",
  error: { __typename: "RefusedError", reference: "reference-1" },
};

const visibility = () => screen.getByRole("combobox", { name: "Profile visibility" });
const gameHistory = () => screen.getByRole("switch", { name: "Show game history" });

function form({
  profileVisibility = "PUBLIC",
  showGameHistory = true,
}: { profileVisibility?: ProfileVisibility; showGameHistory?: boolean } = {}) {
  return (
    <PrivacySettingsForm
      profileVisibility={profileVisibility}
      showGameHistory={showGameHistory}
    />
  );
}

function holdSave() {
  const held = Promise.withResolvers<Saved>();
  vi.mocked(updatePreferences).mockReturnValueOnce(held.promise);
  onTestFinished(() => held.resolve(worked));
  return (outcome: Saved) => act(async () => held.resolve(outcome));
}

async function press(control: HTMLElement) {
  await act(async () => fireEvent.click(control));
}

beforeEach(() => {
  vi.mocked(updatePreferences).mockReset().mockResolvedValue(worked);
  vi.mocked(toast.add).mockReset();
});

it("changing a setting and changing it back sends both", async () => {
  const { rerender } = renderWithMessages(form());

  await pickOption("Profile visibility", "Private");
  await press(gameHistory());
  rerender(form({ profileVisibility: "PRIVATE", showGameHistory: false }));
  await pickOption("Profile visibility", "Public");
  await press(gameHistory());

  expect(vi.mocked(updatePreferences).mock.calls).toEqual([
    ["alice", { profileVisibility: "PRIVATE" }],
    ["alice", { showGameHistory: false }],
    ["alice", { profileVisibility: "PUBLIC" }],
    ["alice", { showGameHistory: true }],
  ]);
});

it("says that a setting was saved once the server has answered", async () => {
  const answer = holdSave();
  renderWithMessages(form());

  await press(gameHistory());
  expect(toast.add).not.toHaveBeenCalled();

  await answer(worked);
  expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: "Settings saved", type: "success" });
});

it("a failure puts the stored value back", async () => {
  renderWithMessages(form());

  const answerVisibility = holdSave();
  await pickOption("Profile visibility", "Private");
  expect(visibility()).toHaveTextContent("Private");
  await answerVisibility({ kind: "failed" });
  expect(visibility()).toHaveTextContent("Public");

  const answerGameHistory = holdSave();
  await press(gameHistory());
  expect(gameHistory()).not.toBeChecked();
  await answerGameHistory({ kind: "failed" });
  expect(gameHistory()).toBeChecked();

  expect(vi.mocked(toast.add).mock.calls).toEqual([
    [{ title: FAILED, type: "error" }],
    [{ title: FAILED, type: "error" }],
  ]);
});

it("a refusal reads the page again and shows the stored value", async () => {
  const answer = holdSave();
  const { rerender } = renderWithMessages(form());

  await pickOption("Profile visibility", "Private");
  rerender(form({ showGameHistory: false }));
  await answer(refused);

  expect(visibility()).toHaveTextContent("Public");
  expect(gameHistory()).not.toBeChecked();
  expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title: REFUSED, type: "error" });
});

it("a control cannot be changed again while it is saved, and another one can", async () => {
  holdSave();
  renderWithMessages(form());

  await press(gameHistory());
  await press(gameHistory());

  expect(updatePreferences).toHaveBeenCalledExactlyOnceWith("alice", { showGameHistory: false });
  expect(gameHistory()).toHaveAttribute("aria-readonly", "true");
  expect(gameHistory()).not.toBeChecked();
  expect(visibility()).not.toHaveAttribute("aria-readonly");

  holdSave();
  await pickOption("Profile visibility", "Private");
  expect(updatePreferences).toHaveBeenLastCalledWith("alice", { profileVisibility: "PRIVATE" });
  expect(visibility()).toHaveAttribute("aria-readonly", "true");

  await pickOption("Profile visibility", "Public");
  expect(updatePreferences).toHaveBeenCalledTimes(2);
  expect(visibility()).toHaveTextContent("Private");
});

it("a letter typed on the closed select saves nothing", async () => {
  renderWithMessages(form({ profileVisibility: "PRIVATE" }));
  act(() => visibility().focus());
  await screen.findByRole("option", { name: "Public", hidden: true });

  await act(async () => fireEvent.keyDown(visibility(), { key: "p" }));

  expect(updatePreferences).not.toHaveBeenCalled();
});

it("shows no profile visibility the app does not know, and saves the game history without sending one", async () => {
  const { container } = renderWithMessages(
    form({ profileVisibility: "FRIENDS" as ProfileVisibility }),
  );
  expect(container).not.toHaveTextContent("FRIENDS");

  await press(gameHistory());

  expect(updatePreferences).toHaveBeenCalledExactlyOnceWith("alice", { showGameHistory: false });
});
