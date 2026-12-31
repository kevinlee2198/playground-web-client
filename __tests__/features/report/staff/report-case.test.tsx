import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { readReportedFile as ReadReportedFile } from "@/features/report/reads/read-reported-file";
import type { dismissReports as DismissReports } from "@/features/report/staff/actions";
import { ReportPart } from "@/graphql/enums.generated";
import { mockDecision, mockReportCase } from "../../../../tests/fixtures/mock-data/reports";
import { renderWithMessages } from "../../../helpers/render-with-messages";

const { readReportedFile, dismissReports, toastAdd } = vi.hoisted(() => ({
  readReportedFile: vi.fn<typeof ReadReportedFile>(),
  dismissReports: vi.fn<typeof DismissReports>(),
  toastAdd: vi.fn(),
}));

vi.mock("@/features/report/reads/read-reported-file", () => ({ readReportedFile }));
vi.mock("@/features/report/staff/actions", () => ({ dismissReports }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: toastAdd } }));
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

import { ReportCase } from "@/features/report/staff/report-case";

const FILE_URL = "https://files.example/held?signature=short";
const copyOf = (overrides: Partial<ReturnType<typeof mockReportCase>["copies"][number]>) => ({
  number: 1,
  createdDate: "2026-12-29T15:00:00Z",
  lines: [],
  file: null,
  ...overrides,
});

function show(overrides?: Parameters<typeof mockReportCase>[0]) {
  return renderWithMessages(<ReportCase reportCase={mockReportCase(overrides)} />);
}
const part = (name: string) => {
  const section = screen.getByRole("heading", { level: 2, name }).parentElement;
  if (!section) throw new Error(`No part ${name}`);
  return within(section);
};
const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${name}`) })));
const question = () => within(screen.getByRole("alertdialog", { name: "Dismiss these reports?" }));

beforeEach(() => {
  readReportedFile.mockResolvedValue({ kind: "loaded", data: FILE_URL });
  dismissReports.mockResolvedValue({
    kind: "worked",
    data: { __typename: "DecideReportResponse" },
  });
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("a reported message", () => {
  it("is shown with its writer, the messages before it and the chat's name", () => {
    show();

    const lines = part("What was reported").getAllByRole("listitem");
    expect(lines.map((line) => line.textContent)).toEqual([
      expect.stringMatching(
        /^Reported messageBig Ben · Ben Stone · @benDec 29, 2026, 9:00\sAMI know where you live$/,
      ),
      expect.stringMatching(/^Before itAda Reed · @adaDec 29, 2026, 8:00\sAMA picture$/),
      "Name of the chatSunday Group",
    ]);
  });

  it("stands beside who is behind it and each report", () => {
    show();

    expect(part("The person behind it").getByText("Big Ben")).toBeInTheDocument();
    const [first, second] = part("The reports").getAllByRole("listitem");
    expect(first).toHaveTextContent("Ada Reed · @ada");
    expect(first).toHaveTextContent(
      "Someone is in danger or being threatened, or a person under 18 is at risk",
    );
    expect(first).toHaveTextContent("“He waited outside”");
    expect(second).toHaveTextContent(
      /^AthleteDec 29, 2026, 11:00\sAMSomething else that breaks the rules$/,
    );
  });
});

describe("a case", () => {
  it("shows every different copy", () => {
    const text = (value: string) => [
      { part: ReportPart.TITLE, text: value, author: null, writtenAt: null },
    ];
    show({ copies: [copyOf({ lines: text("Old") }), copyOf({ number: 3, lines: text("New") })] });

    expect(screen.getByText("Old")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
  });

  it("names each copy's button by the copy's date", () => {
    const file = { isVideo: false };
    show({
      copies: [
        copyOf({ file }),
        copyOf({ number: 3, createdDate: "2026-12-30T15:00:00Z", file }),
      ],
    });

    const buttons = screen.getAllByRole("button", { name: /^Show/ });
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveAccessibleName(
      /^Show the picture As it was on Dec 29, 2026, 10:00\sAM$/,
    );
    expect(buttons[1]).toHaveAccessibleName(
      /^Show the picture As it was on Dec 30, 2026, 10:00\sAM$/,
    );
  });

  it("says when a copy is empty, and when nobody with an account is behind it", () => {
    show({ copies: [copyOf({})], responsible: null });

    expect(screen.getByText("No text and no picture.")).toBeInTheDocument();
    expect(screen.getByText("Nobody with an account.")).toBeInTheDocument();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])("that is urgent: %s, links %i times to the procedure", (urgent, times) => {
    show({ waiting: { urgent, count: 1, since: "2026-12-29T15:00:00Z" } });

    expect(screen.queryAllByRole("link", { name: "Procedure for urgent reports" })).toHaveLength(times);
  });

  it("that waits for nothing shows what was decided and offers no Dismiss", () => {
    show({ waiting: null, actions: [mockDecision()] });

    expect(part("Decided before").getByText("Dismissed by Sam Staff")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();
  });
});

describe("Show", () => {
  it("asks for the file's address only when it is pressed, and Hide forgets it", async () => {
    show();
    expect(readReportedFile).not.toHaveBeenCalled();

    await press("Show the picture");

    expect(readReportedFile).toHaveBeenCalledExactlyOnceWith({ caseId: "case-1", copyNumber: 1 });
    expect(screen.getByRole("img", { name: "The reported picture" })).toHaveAttribute("src", FILE_URL);

    await press("Hide the picture");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    await press("Show the picture");
    expect(readReportedFile).toHaveBeenCalledTimes(2);
  });

  it("plays a video without sound", async () => {
    show({ copies: [copyOf({ file: { isVideo: true } })] });

    await press("Show the video");

    const video = screen.getByLabelText<HTMLVideoElement>("The reported video");
    expect(video).toHaveAttribute("src", FILE_URL);
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(false);
  });

  it.each([
    ["failed", "Something went wrong. Try again."],
    ["notFound", "Something went wrong. Try again."],
    ["signIn", "Sign in, then try again."],
  ] as const)("that ends with %s says so and can be pressed again", async (kind, sentence) => {
    readReportedFile.mockResolvedValueOnce({ kind });
    show();

    await press("Show the picture");
    expect(screen.getByRole("alert")).toHaveTextContent(sentence);

    await press("Show the picture");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(screen.getByRole("img")).toBeInTheDocument();
  });

  it("takes away a file whose address no longer works", async () => {
    show();
    await press("Show the picture");

    fireEvent.error(screen.getByRole("img"));

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  });
});

describe("Dismiss", () => {
  const confirm = () =>
    act(async () => fireEvent.click(question().getByRole("button", { name: "Dismiss" })));

  it("asks first, and covers the reports up to the last one shown", async () => {
    show({
      waiting: { urgent: false, count: 1, since: "2026-12-29T16:00:00Z" },
      actions: [mockDecision()],
    });
    await press("Dismiss");
    expect(dismissReports).not.toHaveBeenCalled();

    await confirm();

    expect(dismissReports).toHaveBeenCalledExactlyOnceWith("me", "case-1", 2);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps the question open when no answer came", async () => {
    dismissReports.mockResolvedValue({ kind: "failed" });
    show();
    await press("Dismiss");

    await confirm();

    expect(toastAdd).toHaveBeenCalledExactlyOnceWith({
      title: "Something went wrong. Try again.",
      type: "error",
    });
    expect(question().getByRole("button", { name: "Dismiss" })).toBeEnabled();
  });

  it("closes the question when it can't be done", async () => {
    dismissReports.mockResolvedValue({
      kind: "refused",
      error: { __typename: "RefusedError", reference: "reference-1" },
    });
    show();
    await press("Dismiss");

    await confirm();

    expect(toastAdd).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
