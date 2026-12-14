import type {
  GameParticipant,
  TeamInstanceDetail,
  TeamInstanceNode,
} from "@/lib/types/game";

export function deriveTeamName(
  team: TeamInstanceNode | TeamInstanceDetail,
  fallback: string,
): string {
  if (team.name) return team.name;

  const memberNames = [
    ...team.roster.map((u) => u.displayName),
    ...team.guests.map((g) => g.displayName),
  ].filter((n) => n.trim().length > 0);

  if (memberNames.length === 0) return fallback;
  if (memberNames.length === 1) return memberNames[0];
  if (memberNames.length === 2) return `${memberNames[0]} & ${memberNames[1]}`;
  return `${memberNames[0]}, ${memberNames[1]} +${memberNames.length - 2}`;
}

export function getParticipantName(
  participant: GameParticipant,
  t: (key: string) => string,
): string {
  if (participant.__typename === "TeamInstance") {
    return deriveTeamName(participant, t("leagues.team.unnamed"));
  }
  const who = participant.participant;
  if (who === null) return t("game.participants.formerPlayer");
  if (who.__typename === "HiddenUser") return t("game.participants.hiddenPlayer");
  return who.displayName;
}
