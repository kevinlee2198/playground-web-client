import type { GameCardFragment } from "@/features/game/game-card.generated";
import { GameCard } from "./game-card";

export function gameCardId(gameId: string): string {
  return `game-card-${gameId}`;
}

interface GameCardGridProps {
  edges: { node: GameCardFragment; distance?: number | null }[];
  showFollowing: boolean;
  showPlace?: boolean;
}

export function GameCardGrid({ edges, showFollowing, showPlace }: GameCardGridProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {edges.map(({ node, distance }) => (
        <div key={node.id} id={gameCardId(node.id)} className="grid">
          <GameCard
            game={node}
            distance={distance}
            showFollowing={showFollowing}
            showPlace={showPlace}
          />
        </div>
      ))}
    </div>
  );
}
