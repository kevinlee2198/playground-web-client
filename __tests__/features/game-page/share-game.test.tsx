import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: addToast } }));

import { ShareGame } from "@/features/game-page/share-game";
import { GameVisibility } from "@/graphql/enums.generated";
import { MADE_UP_TOKEN } from "../../../tests/fixtures/mock-data/games";
import { renderWithMessages } from "../../helpers/render-with-messages";

const { PUBLIC, PROTECTED, LINK, PRIVATE } = GameVisibility;
const PLAIN = "http://localhost:3000/en/game/1";
const WITH_TOKEN = `${PLAIN}?token=${MADE_UP_TOKEN}`;

const share = vi.fn();
const writeText = vi.fn();

function offer(browser: { share?: typeof share; clipboard: { writeText: typeof writeText } }) {
  vi.stubGlobal("navigator", browser);
}

function show(visibility: GameVisibility, shareToken: string | null = null) {
  renderWithMessages(<ShareGame game={{ id: "1", visibility, shareToken }} />);
}

async function press() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Share" })));
}

beforeEach(() => {
  vi.clearAllMocks();
  share.mockResolvedValue(undefined);
  writeText.mockResolvedValue(undefined);
  offer({ clipboard: { writeText } });
  window.history.replaceState(null, "", "/en/game/1?token=an-older-one");
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it.each([
  ["with its token for anyone with the link", LINK, MADE_UP_TOKEN, WITH_TOKEN],
  ["plain for a game everyone may see", PUBLIC, null, PLAIN],
  ["plain for a game everyone may see and joins by invitation", PROTECTED, null, PLAIN],
])("copies the address %s, and says so", async (_what, visibility, shareToken, address) => {
  show(visibility, shareToken);

  await press();

  expect(writeText).toHaveBeenCalledExactlyOnceWith(address);
  expect(addToast).toHaveBeenCalledExactlyOnceWith({ title: "Link copied", type: "success" });
});

it("hands the address to the device where it can share, without a message", async () => {
  offer({ share, clipboard: { writeText } });
  show(LINK, MADE_UP_TOKEN);

  await press();

  expect(share).toHaveBeenCalledExactlyOnceWith({ url: WITH_TOKEN });
  expect(writeText).not.toHaveBeenCalled();
  expect(addToast).not.toHaveBeenCalled();
});

it("says nothing when the person closes the device's sheet", async () => {
  share.mockRejectedValue(new DOMException("closed", "AbortError"));
  offer({ share, clipboard: { writeText } });
  show(PUBLIC);

  await press();

  expect(addToast).not.toHaveBeenCalled();
});

it("says that it went wrong when the address could not be copied", async () => {
  writeText.mockRejectedValue(new DOMException("not allowed", "NotAllowedError"));
  show(PUBLIC);

  await press();

  expect(addToast).toHaveBeenCalledExactlyOnceWith({
    title: "Something went wrong. Try again.",
    type: "error",
  });
});

it.each([
  ["for the people in it", PRIVATE],
  ["for anyone with the link whose link has ended", LINK],
])("is not there for a game %s", (_what, visibility) => {
  show(visibility);

  expect(screen.queryByRole("button")).toBeNull();
});
