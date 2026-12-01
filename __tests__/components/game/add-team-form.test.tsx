import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

vi.mock("@/app/[locale]/game/participant-actions", () => ({
  addTeamParticipant: vi.fn(),
}));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { addTeamParticipant } from "@/app/[locale]/game/participant-actions";
import { AddTeamForm } from "@/components/game/add-team-form";

function renderForm() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <AddTeamForm gameId={7} />
    </NextIntlClientProvider>,
  );
  return {
    name: screen.getByLabelText(/team name/i),
    submit: screen.getByRole("button", { name: /add team/i }),
  };
}

describe("AddTeamForm", () => {
  beforeEach(() => {
    vi.mocked(addTeamParticipant).mockReset();
    vi.mocked(addTeamParticipant).mockResolvedValue({ success: true });
  });

  it("rejects a name that is only spaces without calling the server", async () => {
    const { name, submit } = renderForm();

    fireEvent.change(name, { target: { value: "   " } });
    fireEvent.click(submit);

    expect(await screen.findByText("Required")).toBeInTheDocument();
    expect(addTeamParticipant).not.toHaveBeenCalled();
  });

  it("sends the name without surrounding spaces", async () => {
    const { name, submit } = renderForm();

    fireEvent.change(name, { target: { value: "  Reds  " } });
    fireEvent.click(submit);

    await waitFor(() =>
      expect(addTeamParticipant).toHaveBeenCalledWith({
        gameId: 7,
        name: "Reds",
        description: undefined,
      }),
    );
  });
});
