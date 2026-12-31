export const PARTICIPANTS_TITLE_ID = "participants-title";

export function participantsTitle(): HTMLElement | null {
  return document.getElementById(PARTICIPANTS_TITLE_ID);
}

export function focusParticipantsTitle(): void {
  participantsTitle()?.focus({ preventScroll: true });
}
