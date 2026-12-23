import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { GameVisibility } from "@/graphql/enums.generated";
import { currentSession, SignedOutError } from "@/lib/graphql/access-token";
import { authRequest, type GraphQLError } from "@/lib/graphql/request";
import { ErrorClassification } from "@/lib/graphql-error-classification";
import type { GameStatsSnapshot } from "@/lib/stats/categories";
import { loadGameStats } from "@/lib/stats/load-game-stats";
import { GameCatchUpDocument } from "./game-catch-up.generated";

export interface GameCatchUp {
  game: GameDetailFragment;
  stats: GameStatsSnapshot;
}

const NO_STORE = { "Cache-Control": "no-store" };

function failure(status: number) {
  return new Response(null, { status, headers: NO_STORE });
}

function saysNoGame({ extensions: { classification } }: GraphQLError) {
  return (
    classification === ErrorClassification.NOT_FOUND ||
    classification === ErrorClassification.FORBIDDEN
  );
}

async function isSignedOut() {
  const session = await currentSession();
  return !session?.user;
}

export async function GET(_request: Request, { params }: RouteContext<"/api/games/[id]/live">) {
  const { id } = await params;
  try {
    const { data, errors = [] } = await authRequest(GameCatchUpDocument, { id });
    const game = data?.game;
    if (!game) return failure(errors.every(saysNoGame) ? 404 : 502);
    if (game.visibility === GameVisibility.PRIVATE && (await isSignedOut())) {
      return failure(404);
    }
    const catchUp: GameCatchUp = { game, stats: await loadGameStats(game) };
    return Response.json(catchUp, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof SignedOutError) return failure(401);
    console.error("Failed to read a game to catch up:", error);
    return failure(502);
  }
}
