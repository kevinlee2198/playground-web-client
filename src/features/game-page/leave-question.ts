import type { Translator } from "@/i18n/translator";

interface Leaving {
  isLogged: boolean;
  canAddParticipants: boolean;
  losesNumbers: boolean;
  losses: string;
}

export function leaveQuestion(
  { isLogged, canAddParticipants, losesNumbers, losses }: Leaving,
  t: Translator,
): string {
  if (!isLogged) return losses;
  const wayBack = t(
    canAddParticipants ? "game.participants.leaveOnlyYouReturn" : "game.participants.leaveIsFinal",
  );
  return losesNumbers ? `${losses} ${wayBack}` : wayBack;
}
