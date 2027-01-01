import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/features/game-page/score-actions", () => ({ forfeitGame: vi.fn() }));
vi.mock("@/components/auth/page-person", () => ({ usePageSubject: () => "alice" }));
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));

import { ForfeitDialog } from "@/features/game-page/forfeit-dialog";
import { forfeitGame } from "@/features/game-page/score-actions";
import { basketballGameDetail } from "../../helpers/basketball-game-detail";
import { renderWithMessages } from "../../helpers/render-with-messages";

const onOpenChange = vi.fn();

beforeEach(() => {
  vi.mocked(forfeitGame)
    .mockReset()
    .mockResolvedValue({ kind: "worked", data: { __typename: "ForfeitGameResponse" } });
  onOpenChange.mockReset();
  renderWithMessages(
    <ForfeitDialog game={basketballGameDetail()} open onOpenChange={onOpenChange} />,
  );
});

it.each([
  ["Team Alpha", "11"],
  ["Team Beta", "10"],
  ["Both Teams", null],
])("when %s did not play, side %s wins", async (name, winnerSideId) => {
  expect(
    screen.getByRole("alertdialog", { name: "Which team did not play?" }),
  ).toHaveTextContent("everybody in the game is told");

  fireEvent.click(screen.getByRole("button", { name }));

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
  expect(forfeitGame).toHaveBeenCalledExactlyOnceWith("alice", { gameId: "1", winnerSideId });
});

it("sends nothing when the person leaves", () => {
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
  expect(forfeitGame).not.toHaveBeenCalled();
});
