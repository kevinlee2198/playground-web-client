import { beforeEach, describe, it, expect, vi } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { pickOption } from "../../helpers/pick-option";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { ProfileVisibility } from "@/graphql/enums.generated";

const { mockUpdatePreferences, mockToastAdd } = vi.hoisted(() => ({
  mockUpdatePreferences: vi.fn(),
  mockToastAdd: vi.fn(),
}));

vi.mock("@/app/[locale]/settings/actions", () => ({
  updatePreferences: mockUpdatePreferences,
}));
vi.mock("@/components/ui/toast", () => ({
  toast: { add: mockToastAdd },
}));

import { PrivacySettingsForm } from "@/app/[locale]/settings/privacy/privacy-settings-form";

const INVALID = "This value couldn't be saved. Check it and try again.";
const saveButton = () => screen.getByRole("button", { name: "Save changes" });

function renderForm(profileVisibility: ProfileVisibility = ProfileVisibility.PUBLIC) {
  return renderWithMessages(
    <PrivacySettingsForm profileVisibility={profileVisibility} showGameHistory />,
  );
}

async function submitWithChange() {
  renderForm();
  await pickOption("Profile visibility", "Private");
  fireEvent.click(saveButton());
}

beforeEach(() => {
  mockUpdatePreferences.mockReset();
  mockToastAdd.mockReset();
});

describe("PrivacySettingsForm server errors", () => {
  const refused = {
    success: false,
    errorType: "InvalidInputError",
    message: "m",
    field: "profileVisibility",
    code: "NULL_NOT_ALLOWED",
  };

  it("shows an inline error on the field named by InvalidInputError", async () => {
    mockUpdatePreferences.mockResolvedValue(refused);

    await submitWithChange();

    expect(await screen.findByText(INVALID)).toBeInTheDocument();
    expect(mockToastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Failed to save settings" }),
    );
  });

  it("calls updatePreferences again when Save is pressed without editing", async () => {
    mockUpdatePreferences.mockResolvedValue(refused);
    await submitWithChange();
    await screen.findByText(INVALID);
    await waitFor(() => expect(saveButton()).toBeEnabled());

    fireEvent.click(saveButton());

    await waitFor(() => expect(mockUpdatePreferences).toHaveBeenCalledTimes(2));
  });

  it("falls back to toast only when field is null", async () => {
    mockUpdatePreferences.mockResolvedValue({
      ...refused,
      errorType: "GRAPHQL_ERROR",
      field: null,
      code: null,
    });

    await submitWithChange();

    await waitFor(() =>
      expect(mockToastAdd).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Failed to save settings" }),
      ),
    );
    expect(screen.queryByText(INVALID)).not.toBeInTheDocument();
  });
});

it("shows no profile visibility the app does not know, and saves the game history without sending one", async () => {
  mockUpdatePreferences.mockResolvedValue({ success: true });
  const { container } = renderForm("FRIENDS" as ProfileVisibility);
  expect(container).not.toHaveTextContent("FRIENDS");

  fireEvent.click(screen.getByRole("switch", { name: "Show game history" }));

  await waitFor(() =>
    expect(mockUpdatePreferences).toHaveBeenCalledExactlyOnceWith({ showGameHistory: false }),
  );
});
