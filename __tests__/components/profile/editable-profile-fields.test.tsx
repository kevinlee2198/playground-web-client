import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { renderWithMessages } from "../../helpers/render-with-messages";

vi.mock("@/components/profile/actions", () => ({ updateUser: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "me" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { updateUser } from "@/components/profile/actions";
import { EditableBiography } from "@/components/profile/editable-biography";
import { EditableDisplayName } from "@/components/profile/editable-display-name";
import { toast } from "@/components/ui/toast";

type Answer = Awaited<ReturnType<typeof updateUser>>;

const WORKED: Answer = { kind: "worked", data: { __typename: "UpdateUserResponse" } };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(updateUser).mockResolvedValue(WORKED);
});

function open(label: string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
  return screen.getByRole("textbox", { name: label });
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

async function save() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
}

describe("editing a text", () => {
  const label = "Edit display name";

  it("sends one save, and closes on what the server then says", async () => {
    const answer = Promise.withResolvers<Answer>();
    onTestFinished(() => answer.resolve(WORKED));
    vi.mocked(updateUser).mockReturnValue(answer.promise);
    const { rerender } = renderWithMessages(<EditableDisplayName displayName="Before" />);
    const field = open(label);

    type(field, "  After ");
    await save();
    await act(async () => fireEvent.submit(field));
    fireEvent.keyDown(field, { key: "Escape" });

    expect(updateUser).toHaveBeenCalledExactlyOnceWith("me", { displayName: "After" });
    expect(field).toBeInTheDocument();
    expect(field).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Saving…" })).toHaveAttribute("aria-disabled", "true");

    await act(async () => answer.resolve(WORKED));
    rerender(<EditableDisplayName displayName="After, as stored" />);

    expect(screen.getByText("After, as stored")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: label })).toHaveFocus();
    expect(toast.add).not.toHaveBeenCalled();
  });

  it("keeps the text and the keyboard's place when saving fails, for another try", async () => {
    vi.mocked(updateUser).mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(<EditableDisplayName displayName="Before" />);
    const field = open(label);
    expect(field).toHaveFocus();
    type(field, "After");

    await save();

    expect(toast.add).toHaveBeenCalledExactlyOnceWith({
      title: "Something went wrong. Try again.",
      type: "error",
    });
    expect(field).toHaveValue("After");
    expect(field).toHaveFocus();
    expect(field).not.toHaveAttribute("readonly");

    await save();

    expect(updateUser).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("sends the old text typed back after a failed save, which may have been stored", async () => {
    vi.mocked(updateUser).mockResolvedValueOnce({ kind: "failed" });
    renderWithMessages(<EditableDisplayName displayName="Before" />);
    const field = open(label);
    type(field, "After");
    await save();

    type(field, "Before");
    await save();

    expect(updateUser).toHaveBeenLastCalledWith("me", { displayName: "Before" });
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps what is being typed when the page is read again, and Cancel shows the new text", () => {
    const { rerender } = renderWithMessages(<EditableDisplayName displayName="Before" />);
    const field = open(label);
    type(field, "Draft");

    rerender(<EditableDisplayName displayName="Changed elsewhere" />);

    expect(field).toHaveValue("Draft");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Changed elsewhere")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: label })).toHaveFocus();
  });

  it("sends nothing when the text was not changed, also if it changed elsewhere meanwhile", async () => {
    const { rerender } = renderWithMessages(<EditableDisplayName displayName="Before" />);
    open(label);
    rerender(<EditableDisplayName displayName="Changed elsewhere" />);

    await save();

    expect(updateUser).not.toHaveBeenCalled();
    expect(screen.getByText("Changed elsewhere")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("does not take the keyboard from another field when a save ends", async () => {
    const answer = Promise.withResolvers<Answer>();
    onTestFinished(() => answer.resolve(WORKED));
    vi.mocked(updateUser).mockReturnValue(answer.promise);
    renderWithMessages(
      <>
        <EditableDisplayName displayName="Before" />
        <EditableBiography biography={null} />
      </>,
    );
    type(open(label), "After");
    await save();
    const biography = open("Edit biography");
    expect(biography).toHaveFocus();

    await act(async () => answer.resolve(WORKED));

    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    expect(biography).toHaveFocus();
  });
});

describe("what can be saved", () => {
  const name = { label: "Edit display name", field: <EditableDisplayName displayName="Before" /> };
  const biography = { label: "Edit biography", field: <EditableBiography biography="Before" /> };

  it.each([
    { what: "a name of only spaces", ...name, text: " \u3000 ", sentence: "Enter a name of up to 50 characters." },
    { what: "a name of 51 characters, an emoji being two", ...name, text: `${"🏀".repeat(25)}a`, sentence: "Enter a name of up to 50 characters." },
    {
      what: "a biography of 6,001 characters, an emoji being two",
      ...biography,
      text: `${"🏀".repeat(3000)}a`,
      sentence: "Enter a biography of up to 6,000 characters.",
    },
  ])("$what is not sent, and one sentence says what to enter", async (tried) => {
    renderWithMessages(tried.field);
    const field = open(tried.label);
    type(field, tried.text);

    screen.getByRole("button", { name: "Save" }).focus();
    await save();

    expect(updateUser).not.toHaveBeenCalled();
    expect(field).toHaveFocus();
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(tried.sentence);

    type(field, "After");

    expect(field).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    {
      what: "a name of 50 characters",
      ...name,
      text: "a".repeat(50),
      input: { displayName: "a".repeat(50) },
      saved: "Display name updated",
    },
    {
      what: "a biography of 6,000 characters",
      ...biography,
      text: "a".repeat(6000),
      input: { biography: "a".repeat(6000) },
      saved: "Biography updated",
    },
    {
      what: "an empty biography, which clears it",
      ...biography,
      text: " ",
      input: { biography: null },
      saved: "Biography updated",
    },
  ])("$what is sent alone, and a screen reader hears that it is saved", async (tried) => {
    renderWithMessages(tried.field);
    type(open(tried.label), tried.text);

    await save();

    expect(updateUser).toHaveBeenCalledExactlyOnceWith("me", tried.input);
    expect(screen.getByRole("status")).toHaveTextContent(tried.saved);
  });

  it.each(["ctrlKey", "metaKey"])("Enter with %s saves a biography", async (modifier) => {
    renderWithMessages(biography.field);
    const field = open(biography.label);
    type(field, "After");

    await act(async () => fireEvent.keyDown(field, { key: "Enter", [modifier]: true }));

    expect(updateUser).toHaveBeenCalledExactlyOnceWith("me", { biography: "After" });
  });

  it("a longer name from sign-in stands in nobody's way while it is left as it is", async () => {
    const long = "a".repeat(60);
    renderWithMessages(<EditableDisplayName displayName={long} />);
    open("Edit display name");

    await save();

    expect(screen.getByRole("heading", { name: long })).toBeInTheDocument();
    expect(updateUser).not.toHaveBeenCalled();
  });
});
