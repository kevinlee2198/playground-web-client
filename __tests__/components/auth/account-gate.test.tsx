import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { openAccount as OpenAccount } from "@/components/auth/open-account";
import { AccountState } from "@/graphql/enums.generated";
import { pickOption } from "../../helpers/pick-option";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Answer = Awaited<ReturnType<typeof OpenAccount>>;

const { openAccount, signOutEverywhere, isLeaving, toast } = vi.hoisted(() => ({
  openAccount: vi.fn<typeof OpenAccount>(),
  signOutEverywhere: vi.fn<(shown: string | null) => Promise<boolean>>(),
  isLeaving: vi.fn(() => false),
  toast: { add: vi.fn() },
}));

vi.mock("@/components/auth/open-account", () => ({ openAccount }));
vi.mock("@/lib/sign-out", () => ({ signOutEverywhere }));
vi.mock("@/lib/who-is-here", () => ({ isLeaving, recheck: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ useSession: () => ({ data: null }) }));
vi.mock("@/components/ui/toast", () => ({ toast }));

import { AccountGate } from "@/components/auth/account-gate";
import { PageSubjectProvider } from "@/components/auth/page-person";

const TOO_YOUNG = "You need to be 18 to have an account. We are deleting what you entered.";
const CHECK = "Check your date of birth.";

const answerOf = (state: AccountState): Answer => ({
  kind: "worked",
  data: { __typename: "OpenAccountResponse", account: { state } },
});

function page(content: ReactNode) {
  return (
    <PageSubjectProvider value="ann">
      <main id="main-content">{content}</main>
    </PageSubjectProvider>
  );
}

async function open(state: "NEEDS_BIRTH_DATE" | "SIGN_IN_ENDED" = AccountState.NEEDS_BIRTH_DATE) {
  const view = renderWithMessages(page(<AccountGate state={state} />));
  await act(() => vi.dynamicImportSettled());
  return view;
}

const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const month = () => screen.getByRole("combobox", { name: "Month" });

async function enter(monthName: string, day: string, year: string) {
  await pickOption("Month", monthName);
  fireEvent.change(field("Day"), { target: { value: day } });
  fireEvent.change(field("Year"), { target: { value: year } });
}

async function press(name: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })));
}

function expectStillEntered(monthName: string, day: string, year: string) {
  expect(month().textContent).toBe(`${monthName}▼`);
  expect(field("Day")).toHaveValue(day);
  expect(field("Year")).toHaveValue(year);
}

beforeEach(() => {
  vi.resetAllMocks();
  isLeaving.mockReturnValue(false);
  signOutEverywhere.mockResolvedValue(true);
  openAccount.mockResolvedValue(answerOf(AccountState.ACTIVE));
});

describe("the question", () => {
  it("asks with empty fields and no hint which answer is accepted", async () => {
    await open();

    const region = screen.getByRole("region", { name: "When were you born?" });
    expect(within(region).getByRole("heading", { level: 1 })).toHaveTextContent("When were you born?");
    expect(region).toHaveTextContent("We ask everybody. Nobody else sees the date.");
    expect(region).not.toHaveTextContent(/18|You are/);
    expectStillEntered("", "", "");
  });

  it("repeats the date with the age, and only once it is a date", async () => {
    vi.setSystemTime("2026-12-31T12:00:00Z");
    try {
      await open();
      await enter("March", "3", "200");
      expect(screen.queryByText(/You are/)).not.toBeInTheDocument();

      fireEvent.change(field("Year"), { target: { value: "2002" } });

      expect(screen.getByText("March 3, 2002. You are 24.")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends the date for the page's person", async () => {
    await open();
    await enter("March", "3", "2002");

    await press("Continue");

    expect(openAccount.mock.calls).toEqual([["ann", "2002-03-03"]]);
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("does not send what is no date, says so, and keeps what was typed", async () => {
    await open();
    await enter("February", "30", "2001");
    field("Year").focus();

    await press("Continue");

    expect(openAccount).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(CHECK);
    expectStillEntered("February", "30", "2001");
    expect(month()).toHaveFocus();
    expect(field("Year")).toBeInvalid();
    expect(field("Year")).toHaveAccessibleDescription(CHECK);
  });

  it("can be sent once the date is corrected", async () => {
    await open();
    await enter("February", "30", "2001");
    await press("Continue");

    fireEvent.change(field("Day"), { target: { value: "28" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await press("Continue");

    expect(openAccount.mock.calls).toEqual([["ann", "2001-02-28"]]);
  });

  it("says the same when the server does not accept the date", async () => {
    openAccount.mockResolvedValue({
      kind: "refused",
      error: { __typename: "InputError", reference: "reference-1" },
    });
    await open();
    await enter("March", "3", "2002");

    await press("Continue");

    expect(screen.getByRole("alert")).toHaveTextContent(CHECK);
    expectStillEntered("March", "3", "2002");
  });

  it("keeps what was typed when something went wrong, and sends it again", async () => {
    openAccount.mockResolvedValueOnce({ kind: "failed" });
    await open();
    await enter("March", "3", "2002");

    await press("Continue");

    expect(toast.add.mock.calls).toEqual([
      [{ title: "Something went wrong. Try again.", type: "error" }],
    ]);
    expectStillEntered("March", "3", "2002");
    await press("Continue");
    expect(openAccount).toHaveBeenCalledTimes(2);
  });

  it("has a way to sign out", async () => {
    await open();

    await press("Sign Out");

    expect(signOutEverywhere.mock.calls).toEqual([["ann"]]);
    expect(openAccount).not.toHaveBeenCalled();
  });

  it("gives the focus to the title of the page that comes after it", async () => {
    const { rerender } = await open();

    rerender(page(<h1>Games</h1>));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Games" })).toHaveFocus());
  });
});

describe("somebody under 18", () => {
  async function answerTooYoung() {
    openAccount.mockResolvedValue(answerOf(AccountState.SIGN_IN_ENDED));
    const view = await open();
    await enter("March", "3", "2015");
    act(() => month().blur());
    await press("Continue");
    return view;
  }

  it("reads why, in place of the question", async () => {
    await answerTooYoung();

    expect(screen.getByRole("heading", { level: 1, name: TOO_YOUNG })).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Continue" })).not.toBeInTheDocument();
  });

  it("goes on reading it when the page is read again", async () => {
    const { rerender } = await answerTooYoung();

    rerender(page(<AccountGate state={AccountState.SIGN_IN_ENDED} />));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(TOO_YOUNG);
  });

  it("is signed out with OK", async () => {
    await answerTooYoung();

    await press("OK");

    expect(signOutEverywhere.mock.calls).toEqual([["ann"]]);
  });
});

describe("a sign-in that has ended", () => {
  it("says that it is being deleted, and signs out with OK", async () => {
    await open(AccountState.SIGN_IN_ENDED);

    expect(
      screen.getByRole("heading", { level: 1, name: "This sign-in is being deleted." }),
    ).toBeInTheDocument();
    await press("OK");
    expect(signOutEverywhere.mock.calls).toEqual([["ann"]]);
  });

  it("says when the sign-out did not finish, and lets the person press again", async () => {
    signOutEverywhere.mockResolvedValue(false);
    await open(AccountState.SIGN_IN_ENDED);

    await press("OK");
    expect(toast.add.mock.calls).toEqual([[{ title: "Sign-out didn't finish.", type: "error" }]]);
    await press("OK");

    expect(signOutEverywhere).toHaveBeenCalledTimes(2);
  });

  it("does not sign out twice at once", async () => {
    isLeaving.mockReturnValue(true);
    await open(AccountState.SIGN_IN_ENDED);

    await press("OK");

    expect(signOutEverywhere).not.toHaveBeenCalled();
  });
});
