import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

vi.mock("@/features/game-page/participant-actions", () => ({
  addTeamParticipant: vi.fn(),
}));

vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));

vi.mock("@/components/ui/toast", () => ({
  toast: { add: vi.fn() },
}));

import { addTeamParticipant } from "@/features/game-page/participant-actions";
import { AddTeamForm } from "@/features/game-page/add-team-form";
import { toast } from "@/components/ui/toast";
import { useChange } from "@/hooks/use-change";

const onSuccess = vi.fn();
const onCancel = vi.fn();

function Form() {
  return (
    <AddTeamForm change={useChange()} gameId="7" onSuccess={onSuccess} onCancel={onCancel} />
  );
}

function renderForm(texts = messages) {
  render(
    <NextIntlClientProvider locale="en" messages={texts}>
      <Form />
    </NextIntlClientProvider>,
  );
  return {
    name: screen.getByLabelText(/team name/i),
    description: screen.getByLabelText("Team Description"),
    submit: screen.getByRole("button", { name: /add team/i }),
  };
}

describe("AddTeamForm", () => {
  beforeEach(() => {
    vi.mocked(addTeamParticipant).mockReset().mockResolvedValue({
      kind: "worked",
      data: { __typename: "AddGameParticipantResponse" },
    });
  });

  it("rejects a name that is only spaces without calling the server", async () => {
    const { name, submit } = renderForm();

    fireEvent.change(name, { target: { value: "   " } });
    fireEvent.click(submit);

    expect(await screen.findByText("Required")).toBeInTheDocument();
    expect(addTeamParticipant).not.toHaveBeenCalled();
  });

  it("takes its placeholders and complaints from the messages", async () => {
    const texts = structuredClone(messages);
    Object.assign(texts.common.errors, {
      required: "[required]",
      tooLong: "[at most {max, number}]",
    });
    Object.assign(texts.game.participants, {
      teamNamePlaceholder: "[name]",
      teamDescriptionPlaceholder: "[description]",
    });
    const { name, description } = renderForm(texts);

    expect(name).toHaveAttribute("placeholder", "[name]");
    expect(description).toHaveAttribute("placeholder", "[description]");

    fireEvent.blur(name);
    expect(await screen.findByText("[required]")).toBeInTheDocument();
    fireEvent.change(name, { target: { value: "a".repeat(256) } });
    fireEvent.blur(name);
    expect(await screen.findByText("[at most 255]")).toBeInTheDocument();
    fireEvent.change(description, { target: { value: "a".repeat(1001) } });
    fireEvent.blur(description);
    expect(await screen.findByText("[at most 1,000]")).toBeInTheDocument();
  });

  it("sends the name without surrounding spaces", async () => {
    const { name, submit } = renderForm();

    fireEvent.change(name, { target: { value: "  Reds  " } });
    fireEvent.click(submit);

    await waitFor(() =>
      expect(addTeamParticipant).toHaveBeenCalledExactlyOnceWith("alice", {
        requestId: expect.any(String),
        gameId: "7",
        name: "Reds",
        description: undefined,
      }),
    );
  });

  it("hands over on Cancel without calling the server", () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(addTeamParticipant).not.toHaveBeenCalled();
  });

  it("clears the entries and hands over once the team was added, without a message", async () => {
    const { name, description, submit } = renderForm();

    fireEvent.change(name, { target: { value: "Reds" } });
    fireEvent.change(description, { target: { value: "The red ones" } });
    fireEvent.click(submit);

    await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(name).toHaveValue("");
    expect(description).toHaveValue("");
    expect(toast.add).not.toHaveBeenCalled();
  });

  it.each([
    ["a failure", { kind: "failed" }],
    [
      "an input error",
      { kind: "refused", error: { __typename: "InputError", reference: "reference-1" } },
    ],
  ] as const)("%s keeps the entries and says so once", async (_name, outcome) => {
    vi.mocked(addTeamParticipant).mockResolvedValue(outcome);
    const { name, description, submit } = renderForm();

    fireEvent.change(name, { target: { value: "Reds" } });
    fireEvent.change(description, { target: { value: "The red ones" } });
    fireEvent.click(submit);

    await waitFor(() =>
      expect(toast.add).toHaveBeenCalledExactlyOnceWith({
        title: "Something went wrong. Try again.",
        type: "error",
      }),
    );
    expect(name).toHaveValue("Reds");
    expect(description).toHaveValue("The red ones");
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("keeps the request id for a retry and makes a new one for the next team", async () => {
    vi.mocked(addTeamParticipant).mockResolvedValueOnce({ kind: "failed" });
    const { name, submit } = renderForm();

    fireEvent.change(name, { target: { value: "Reds" } });
    fireEvent.click(submit);
    await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
    await waitFor(() => expect(submit).not.toHaveAttribute("aria-disabled", "true"));
    fireEvent.click(submit);
    await waitFor(() => expect(name).toHaveValue(""));
    await waitFor(() => expect(submit).not.toHaveAttribute("aria-disabled", "true"));
    fireEvent.change(name, { target: { value: "Blues" } });
    fireEvent.click(submit);
    await waitFor(() => expect(addTeamParticipant).toHaveBeenCalledTimes(3));

    const [first, retry, next] = vi
      .mocked(addTeamParticipant)
      .mock.calls.map(([, input]) => input.requestId);
    expect(first).toEqual(expect.any(String));
    expect(retry).toBe(first);
    expect(next).toEqual(expect.any(String));
    expect(next).not.toBe(first);
  });
});
