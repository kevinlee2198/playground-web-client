import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { GameVisibility } from "@/graphql/enums.generated";
import { currentSession, SignedOutError } from "@/lib/graphql/access-token";
import { parseClassification } from "@/lib/graphql/error-classification";
import type { GraphQLError } from "@/lib/graphql/exchange";
import { authRequest } from "@/lib/graphql/request";
import type { GameStatsSnapshot } from "@/lib/stats/categories";
import { statsSnapshotOf } from "@/lib/stats/stats-snapshot";
import { GameCatchUpDocument } from "./game-catch-up.generated";

export interface GameCatchUp {
  game: GameDetailFragment;
  stats: GameStatsSnapshot;
}

const NO_STORE = { "Cache-Control": "no-store" };

function failure(status: number) {
  return new Response(null, { status, headers: NO_STORE });
}

function saysNoGame({ extensions }: GraphQLError) {
  return ["NOT_FOUND", "FORBIDDEN"].includes(parseClassification(extensions?.classification));
}

async function isSignedOut() {
  const session = await currentSession();
  return !session?.user;
}

export async function GET(_request: Request, { params }: RouteContext<"/api/games/[id]/live">) {
  const { id } = await params;
  try {
    const { data, errors = [] } = await authRequest(GameCatchUpDocument, { id });
    if (!data?.game) return failure(errors.every(saysNoGame) ? 404 : 502);
    const { stats, ...game } = data.game;
    if (game.visibility === GameVisibility.PRIVATE && (await isSignedOut())) {
      return failure(404);
    }
    const catchUp: GameCatchUp = { game, stats: statsSnapshotOf(game.sportType, stats) };
    return Response.json(catchUp, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof SignedOutError) return failure(401);
    console.error("Failed to read a game to catch up:", error);
    return failure(502);
  }
}
