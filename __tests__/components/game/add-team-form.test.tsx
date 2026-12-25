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
      <AddTeamForm gameId="7" />
    </NextIntlClientProvider>,
  );
  return {
    name: screen.getByLabelText(/team name/i),
    submit: screen.getByRole("button", { name: /add team/i }),
  };
}

describe("AddTeamForm", () => {
  beforeEach(() => {
    vi.mocked(addTeamParticipant).mockReset().mockResolvedValue({ success: true });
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
        requestId: expect.any(String),
        gameId: "7",
        name: "Reds",
        description: undefined,
      }),
    );
  });

  it("keeps the request id for a retry and makes a new one for the next team", async () => {
    vi.mocked(addTeamParticipant).mockResolvedValueOnce({ success: false, message: "Failed" });
    const { name, submit } = renderForm();
    const sentIds = () => vi.mocked(addTeamParticipant).mock.calls.map(([input]) => input.requestId);

    fireEvent.change(name, { target: { value: "Reds" } });
    fireEvent.click(submit);
    await screen.findByText("Failed");
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.click(submit);
    await waitFor(() => expect(name).toHaveValue(""));
    await waitFor(() => expect(submit).toBeEnabled());
    fireEvent.change(name, { target: { value: "Blues" } });
    fireEvent.click(submit);
    await waitFor(() => expect(addTeamParticipant).toHaveBeenCalledTimes(3));

    const [first, retry, next] = sentIds();
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
    expect(next).toEqual(expect.any(String));
    expect(next).not.toBe(first);
  });
});
