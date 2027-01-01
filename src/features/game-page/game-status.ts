export const GAME_STATUS_ID = "game-status";

export function gameStatusElement(): HTMLElement | null {
  return document.getElementById(GAME_STATUS_ID);
}
