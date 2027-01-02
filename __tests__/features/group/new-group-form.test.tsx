import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/group/actions", () => ({ createGroup: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));

import { createGroup } from "@/features/group/actions";
import { NewGroupForm } from "@/features/group/new-group-form";
import { toast } from "@/components/ui/toast";
import { renderWithMessages } from "../../helpers/render-with-messages";

const name = () => screen.getByRole("textbox", { name: /^Name/ });
const start = () => fireEvent.click(screen.getByRole("button", { name: "Start the group" }));

function openWith(typed: string) {
  renderWithMessages(<NewGroupForm />);
  fireEvent.change(name(), { target: { value: typed } });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createGroup).mockResolvedValue({
    kind: "worked",
    data: { __typename: "CreateGroupResponse", group: { id: "7" } },
  });
});

it("starts a group with its name, its sport and the time zone of the device, and opens it", async () => {
  openWith(" Tuesday hoops ");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Sport" }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "Basketball" }));
  start();

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/group/7"));
  expect(createGroup).toHaveBeenCalledExactlyOnceWith("alice", {
    requestId: expect.any(String),
    name: "Tuesday hoops",
    sportType: "BASKETBALL",
    timezone: "America/New_York",
  });
});

it("starts a group that plays more than one sport without a sport", async () => {
  openWith("Friends");
  start();

  await waitFor(() => expect(createGroup).toHaveBeenCalledOnce());
  expect(vi.mocked(createGroup).mock.lastCall![1].sportType).toBeUndefined();
});

it.each(["", "   "])("asks for the name %j at its field, and sends nothing", async (typed) => {
  openWith(typed);
  start();

  await waitFor(() => expect(name()).toHaveAccessibleDescription("Required"));
  expect(name()).toHaveFocus();
  expect(createGroup).not.toHaveBeenCalled();
});

it("takes a name of 60 characters, not counting the spaces around it", async () => {
  openWith(`  ${"a".repeat(60)}  `);
  start();

  await waitFor(() => expect(createGroup).toHaveBeenCalledOnce());
  expect(vi.mocked(createGroup).mock.lastCall![1].name).toBe("a".repeat(60));
});

it("says at the field that a name of 61 characters is too long, and sends nothing", async () => {
  openWith("a".repeat(61));
  start();

  await waitFor(() =>
    expect(name()).toHaveAccessibleDescription("Must be 60 characters or less"),
  );
  expect(createGroup).not.toHaveBeenCalled();
});

it("says at the field that the server could not use the name", async () => {
  vi.mocked(createGroup).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "reference-1" },
  });
  openWith("\u2800");
  start();

  await waitFor(() => expect(name()).toHaveAccessibleDescription("Check the name."));
  expect(toast.add).not.toHaveBeenCalled();
});

it("sends one group when it is pressed twice", async () => {
  const answer = Promise.withResolvers<Awaited<ReturnType<typeof createGroup>>>();
  vi.mocked(createGroup).mockReturnValue(answer.promise);
  openWith("Tuesday hoops");
  start();
  const saving = await screen.findByRole("button", { name: "Saving…" });
  fireEvent.click(saving);
  fireEvent.submit(saving.closest("form")!);

  await act(async () => answer.resolve({ kind: "failed" }));
  expect(createGroup).toHaveBeenCalledOnce();
});

it("keeps what was entered after a failure, and asks for the same group again", async () => {
  vi.mocked(createGroup).mockResolvedValueOnce({ kind: "failed" });
  openWith("Tuesday hoops");
  start();
  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(name()).toHaveValue("Tuesday hoops");

  await waitFor(() => expect(screen.getByRole("button", { name: "Start the group" })).toBeEnabled());
  start();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [[, first], [, second]] = vi.mocked(createGroup).mock.calls;
  expect(second).toEqual(first);
});
