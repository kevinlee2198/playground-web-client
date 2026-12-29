import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import type { Translator } from "@/i18n/translator";
import type {
  GameParticipant_TeamInstance_Fragment,
  GameParticipantFragment,
} from "@/graphql/game.generated";
import { isUserRef } from "@/lib/types/game";

export function deriveTeamName(
  team: GameParticipant_TeamInstance_Fragment,
  fallback: string,
): string {
  if (team.name) return team.name;

  const visibleRoster = team.roster.filter(isUserRef);
  const memberNames = [
    ...visibleRoster.map((u) => u.displayName),
    ...team.guests.map((g) => g.displayName),
  ].filter((n) => n.trim().length > 0);
  const hiddenCount = team.roster.length - visibleRoster.length;

  if (memberNames.length === 0) return fallback;
  if (hiddenCount === 0 && memberNames.length === 2) return `${memberNames[0]} & ${memberNames[1]}`;
  const shown = memberNames.slice(0, 2);
  const overflow = memberNames.length - shown.length + hiddenCount;
  return overflow === 0 ? shown[0] : `${shown.join(", ")} +${overflow}`;
}

export function getParticipantName(
  participant: GameParticipantFragment,
  t: Translator,
): string {
  if (participant.__typename === "TeamInstance") {
    return deriveTeamName(participant, t("leagues.team.unnamed"));
  }
  const who = participant.participant;
  if (who === null) return t("game.participants.formerPlayer");
  if (who.__typename === "HiddenUser") return t("game.participants.hiddenPlayer");
  return who.displayName;
}

export function rosterUserIds({ edges }: GameDetailFragment["participants"]): Set<string> {
  const members = edges.flatMap(({ node }) =>
    node.__typename === "TeamInstance" ? node.roster : [node.participant],
  );
  return new Set(members.filter(isUserRef).map(({ id }) => id));
}
