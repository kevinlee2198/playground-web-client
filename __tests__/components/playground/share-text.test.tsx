import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));

import { ShareText } from "@/components/playground/share-text";
import { renderWithMessages } from "../../helpers/render-with-messages";

const URL = "http://localhost:3000/en/game/1";
const share = vi.fn();
const writeText = vi.fn();

async function press() {
  renderWithMessages(<ShareText text="Tonight. 8 in" path="/game/1" />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Share" })));
}

beforeEach(() => {
  vi.clearAllMocks();
  share.mockResolvedValue(undefined);
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("copies the text with the address, and says so", async () => {
  await press();

  expect(writeText).toHaveBeenCalledExactlyOnceWith(`Tonight. 8 in ${URL}`);
  expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: "Link copied", type: "success" });
});

it("hands both to the device where it can share, without a message", async () => {
  vi.stubGlobal("navigator", { share, clipboard: { writeText } });
  await press();

  expect(share).toHaveBeenCalledExactlyOnceWith({ text: "Tonight. 8 in", url: URL });
  expect(writeText).not.toHaveBeenCalled();
  expect(addToast).not.toHaveBeenCalled();
});

it("says nothing when the person closes the device's sheet", async () => {
  share.mockRejectedValue(new DOMException("closed", "AbortError"));
  vi.stubGlobal("navigator", { share, clipboard: { writeText } });
  await press();

  expect(addToast).not.toHaveBeenCalled();
});

it("says that it went wrong when nothing could be copied", async () => {
  writeText.mockRejectedValue(new DOMException("not allowed", "NotAllowedError"));
  await press();

  expect(addToast).toHaveBeenCalledExactlyOnceWith({
    title: "Something went wrong. Try again.",
    type: "error",
  });
});
