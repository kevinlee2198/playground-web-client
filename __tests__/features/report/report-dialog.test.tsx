import { act, fireEvent, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/report/actions", () => ({ report: vi.fn() }));
vi.mock("@/features/people/actions", () => ({ blockUser: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { toast } from "@/components/ui/toast";
import { blockUser } from "@/features/people/actions";
import { report } from "@/features/report/actions";
import { ReportDialog } from "@/features/report/report-dialog";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

type Sent = Awaited<ReturnType<typeof report>>;

const THANKS = "Thank you. We look at every report, and at urgent ones within a day.";
const DANGER =
  "Someone is in danger or being threatened, or a person under 18 is at risk";
const EMERGENCY = "In an emergency, call 911 first.";
const MAY_GUESS = "If we remove it, they may guess.";
const ASK_ORGANIZER = "A wrong score or time? Ask the organizer.";

const worked: Sent = { kind: "worked", data: { __typename: "ReportResponse" } };
const refusedWith = (__typename: "RefusedError" | "InputError" | "RateLimitedError"): Sent => ({
  kind: "refused",
  error: { __typename, reference: "reference-1" },
});

const message = { thing: "message", subject: { chatMessageId: "m1" } } as const;
const game = { thing: "game", subject: { gameId: "g1" } } as const;

const onOpenChange = vi.fn();
const onReadAgain = vi.fn();
const onBlocked = vi.fn();
const ben = { id: "ben", displayName: "Ben", onBlocked };

function dialog(props: Partial<ComponentProps<typeof ReportDialog>> = {}) {
  return (
    <ReportDialog
      open
      onOpenChange={onOpenChange}
      reported={message}
      onReadAgain={onReadAgain}
      {...props}
    />
  );
}

const show = (props?: Parameters<typeof dialog>[0]) => renderWithMessages(dialog(props));
const button = (name: string) => screen.getByRole("button", { name });
const note = () => screen.getByRole("textbox", { name: "Anything we should know? (optional)" });
const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const write = (value: string) => fireEvent.change(note(), { target: { value } });
const press = (name: string) => act(async () => fireEvent.click(button(name)));

const said = (title: string) =>
  expect(toast.add).toHaveBeenCalledExactlyOnceWith({ title, type: "error" });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(report).mockResolvedValue(worked);
});

it.each([
  ["person", { userId: "u1" }],
  ["game", { gameId: "g1" }],
  ["message", { chatMessageId: "m1" }],
  ["picture", { gameMediaId: "p1" }],
  ["video", { gameMediaId: "v1" }],
  ["link", { gameMediaId: "l1" }],
] as const)("says that a %s is reported, and sends which", async (thing, subject) => {
  show({ reported: { thing, subject } });
  expect(screen.getByRole("dialog", { name: `Report this ${thing}` })).toBeInTheDocument();

  choose("An intimate picture");
  await press("Send");

  expect(report).toHaveBeenCalledExactlyOnceWith("me", {
    requestId: expect.any(String),
    subject,
    reason: "INTIMATE_IMAGE",
    note: undefined,
  });
});

it("sends the link of a game that has one", async () => {
  show({ reported: { ...game, shareToken: MADE_UP_TOKEN } });
  choose("An intimate picture");
  await press("Send");

  expect(report).toHaveBeenCalledExactlyOnceWith(
    "me",
    expect.objectContaining({ subject: game.subject, shareToken: MADE_UP_TOKEN }),
  );
});

describe("what is said before sending", () => {
  it("names what we will see of a message, and that nobody is told", () => {
    show();

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "We will see this message and the five before it. We don’t tell them who reported it.",
    );
    expect(screen.queryByText(ASK_ORGANIZER)).not.toBeInTheDocument();
  });

  it("adds in a chat of two that they may guess", () => {
    show({ isChatOfTwo: true });

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      `We will see this message and the five before it. We don’t tell them who reported it. ${MAY_GUESS}`,
    );
  });

  it("sends a wrong score to the organizer on a game", () => {
    show({ reported: game });

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "We will see it as it is now. We don’t tell them who reported it.",
    );
    expect(screen.getByText(ASK_ORGANIZER)).toBeInTheDocument();
  });

  it("names the emergency number only with the first reason", () => {
    show();
    expect(screen.queryByText(EMERGENCY)).not.toBeInTheDocument();

    choose(DANGER);
    expect(screen.getByRole("status")).toHaveTextContent(EMERGENCY);

    choose("An intimate picture");
    expect(screen.queryByText(EMERGENCY)).not.toBeInTheDocument();
  });

  it("gives examples of the last reason", () => {
    show();

    expect(
      screen.getByRole("radio", { name: "Something else that breaks the rules" }),
    ).toHaveAccessibleDescription("such as abuse, spam or a fake account");
  });
});

it("asks for a reason, and goes to the reasons, when none is chosen", async () => {
  show();

  await press("Send");

  expect(report).not.toHaveBeenCalled();
  expect(screen.getByRole("radiogroup", { name: "What is wrong?" })).toHaveAccessibleDescription(
    "Required",
  );
  expect(screen.getByRole("radio", { name: DANGER })).toHaveFocus();

  choose(DANGER);
  expect(screen.queryByText("Required")).not.toBeInTheDocument();
});

it("does not send a note that is longer than the server takes", async () => {
  show();
  choose(DANGER);
  write("x".repeat(1001));

  await press("Send");

  expect(report).not.toHaveBeenCalled();
  expect(note()).toHaveAccessibleDescription("Must be 1,000 characters or less");
  expect(note()).toHaveFocus();
});

it("does not count the spaces around a note, which are not sent", async () => {
  const longest = "x".repeat(1000);
  show();
  choose(DANGER);
  write(` ${longest} `);

  await press("Send");

  expect(report).toHaveBeenCalledExactlyOnceWith("me", expect.objectContaining({ note: longest }));
});

it("cannot be closed or sent twice while it sends", async () => {
  const answer = Promise.withResolvers<Sent>();
  vi.mocked(report).mockReturnValue(answer.promise);
  show();
  choose(DANGER);

  await press("Send");
  await press("Send");
  fireEvent.keyDown(note(), { key: "Escape" });

  expect(report).toHaveBeenCalledOnce();
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(button("Cancel")).toBeDisabled();
  await act(async () => answer.resolve(worked));
});

it("keeps what was entered after a failure, and sends it as the same report", async () => {
  vi.mocked(report).mockResolvedValueOnce({ kind: "failed" });
  show();
  choose(DANGER);
  write("He knows where I live");

  await press("Send");

  said("Something went wrong. Try again.");
  expect(note()).toHaveValue("He knows where I live");
  expect(screen.getByRole("radio", { name: DANGER })).toBeChecked();

  await press("Send");

  const [first, second] = vi.mocked(report).mock.calls;
  expect(second).toEqual(first);
  expect(screen.getByText(THANKS)).toBeInTheDocument();
});

it("is another report, and empty, when it is opened again", async () => {
  const { rerender } = show();
  choose(DANGER);
  write("First");
  await press("Send");

  rerender(dialog({ open: false }));
  await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  rerender(dialog());

  expect(note()).toHaveValue("");
  choose(DANGER);
  await press("Send");
  const [first, second] = vi.mocked(report).mock.calls;
  expect(second[1].requestId).not.toBe(first[1].requestId);
});

it("closes and reads again when the thing can no longer be reported", async () => {
  vi.mocked(report).mockResolvedValue(refusedWith("RefusedError"));
  show();
  choose(DANGER);

  await press("Send");

  said("That's no longer possible. This page now shows the latest.");
  expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  expect(onReadAgain).toHaveBeenCalledOnce();
});

it.each([
  ["RateLimitedError", "That's too many in a short time. Try again later."],
  ["InputError", "Must be 1,000 characters or less"],
] as const)("stays open after a %s and says one sentence", async (error, sentence) => {
  vi.mocked(report).mockResolvedValue(refusedWith(error));
  show();
  choose(DANGER);
  write("Keep this");

  await press("Send");

  said(sentence);
  expect(note()).toHaveValue("Keep this");
  expect(onOpenChange).not.toHaveBeenCalled();
});

describe("after sending", () => {
  async function sendReport(props?: Parameters<typeof dialog>[0]) {
    show(props);
    choose(DANGER);
    await press("Send");
  }

  it("thanks where the keyboard is, and offers only to close where nobody is named", async () => {
    await sendReport({ reported: game });

    expect(screen.getByText(THANKS)).toHaveFocus();
    expect(screen.queryByRole("button", { name: /^Block/ })).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[0]);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("blocks the person with one press", async () => {
    vi.mocked(blockUser).mockResolvedValue({
      kind: "worked",
      data: { __typename: "BlockUserResponse" },
    });
    await sendReport({ personToBlock: ben });

    await press("Block Ben");

    expect(blockUser).toHaveBeenCalledExactlyOnceWith("me", "ben");
    expect(onBlocked).toHaveBeenCalledOnce();
  });

  it("can be asked to block again after a failure", async () => {
    vi.mocked(blockUser).mockResolvedValue({ kind: "failed" });
    await sendReport({ personToBlock: ben });

    await press("Block Ben");

    said("Something went wrong. Try again.");
    expect(button("Block Ben")).toBeEnabled();
    expect(onBlocked).not.toHaveBeenCalled();
  });

  it("closes and reads again when the person can no longer be blocked", async () => {
    vi.mocked(blockUser).mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    await sendReport({ personToBlock: ben });

    await press("Block Ben");

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(onReadAgain).toHaveBeenCalledOnce();
    expect(onBlocked).not.toHaveBeenCalled();
  });
});
