import type { GameListFragment } from "@/features/game/game-list.generated";
import { GameCard } from "./game-card";

export function gameCardId(gameId: string): string {
  return `game-card-${gameId}`;
}

interface GameCardGridProps {
  edges: GameListFragment["edges"];
  showFollowing: boolean;
}

export function GameCardGrid({ edges, showFollowing }: GameCardGridProps) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {edges.map(({ node, distance }) => (
        <div key={node.id} id={gameCardId(node.id)} className="grid">
          <GameCard game={node} distance={distance} showFollowing={showFollowing} />
        </div>
      ))}
    </div>
  );
}
