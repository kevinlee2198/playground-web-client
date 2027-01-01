import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("@/features/league/actions", () => ({ createLeague: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ replace, refresh: vi.fn() }) }));

import { createLeague } from "@/features/league/actions";
import { NewLeagueForm } from "@/features/league/new-league-form";
import { toast } from "@/components/ui/toast";
import { renderWithMessages } from "../../helpers/render-with-messages";

const name = () => screen.getByRole("textbox", { name: /^Name/ });
const sport = () => screen.getByRole("combobox", { name: /^Sport/ });
const format = () => screen.getByRole("combobox", { name: /^Format/ });
const start = () => fireEvent.click(screen.getByRole("button", { name: "Start the league" }));

async function pick(box: HTMLElement, option: string) {
  fireEvent.keyDown(box, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

async function fillIn() {
  renderWithMessages(<NewLeagueForm />);
  fireEvent.change(name(), { target: { value: " Autumn league " } });
  await pick(sport(), "Soccer");
  await pick(format(), "7v7");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createLeague).mockResolvedValue({
    kind: "worked",
    data: { __typename: "CreateLeagueResponse", league: { id: "7" } },
  });
});

it("starts a public league with a first season, and opens its teams", async () => {
  await fillIn();
  expect(screen.getByRole("radio", { name: "Everyone" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "Everyone" })).toHaveAccessibleDescription(
    "Everyone can see the teams, their players and the games.",
  );
  start();

  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/league/7?tab=teams"));
  expect(createLeague).toHaveBeenCalledExactlyOnceWith("alice", {
    requestId: expect.any(String),
    name: "Autumn league",
    firstSeasonName: "Season 1",
    visibility: "PUBLIC",
    timezone: "America/New_York",
    gameDefaults: { soccer: { format: "SEVEN_ON_SEVEN" } },
  });
});

it("starts a league only for its people", async () => {
  await fillIn();
  fireEvent.click(screen.getByRole("radio", { name: "Only the league" }));
  start();

  await waitFor(() => expect(createLeague).toHaveBeenCalledOnce());
  expect(vi.mocked(createLeague).mock.lastCall![1].visibility).toBe("UNLISTED");
});

it("asks for the format again after another sport, and for none in a sport without one", async () => {
  await fillIn();
  await pick(sport(), "Basketball");
  start();
  await waitFor(() => expect(format()).toHaveAccessibleDescription("Select a format"));
  expect(createLeague).not.toHaveBeenCalled();

  await pick(sport(), "Baseball");
  start();
  await waitFor(() => expect(createLeague).toHaveBeenCalledOnce());
  expect(vi.mocked(createLeague).mock.lastCall![1].gameDefaults).toEqual({ baseball: {} });
});

it("says at each field what is missing, and sends nothing", async () => {
  renderWithMessages(<NewLeagueForm />);
  start();

  await waitFor(() => expect(name()).toHaveAccessibleDescription("Required"));
  expect(sport()).toHaveAccessibleDescription("Select a sport");
  expect(name()).toHaveFocus();
  expect(createLeague).not.toHaveBeenCalled();
});

it("says at the field that the server could not use the name", async () => {
  vi.mocked(createLeague).mockResolvedValue({
    kind: "refused",
    error: { __typename: "InputError", reference: "reference-1" },
  });
  await fillIn();
  start();

  await waitFor(() => expect(name()).toHaveAccessibleDescription("Check the name."));
  expect(toast.add).not.toHaveBeenCalled();
});

it("keeps what was entered after a failure, and asks for the same league again", async () => {
  vi.mocked(createLeague).mockResolvedValueOnce({ kind: "failed" });
  await fillIn();
  start();
  await waitFor(() => expect(toast.add).toHaveBeenCalledOnce());
  expect(name()).toHaveValue(" Autumn league ");

  await waitFor(() => expect(screen.getByRole("button", { name: "Start the league" })).toBeEnabled());
  start();
  await waitFor(() => expect(replace).toHaveBeenCalledOnce());
  const [[, first], [, second]] = vi.mocked(createLeague).mock.calls;
  expect(second).toEqual(first);
});
