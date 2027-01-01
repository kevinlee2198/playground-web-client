import { randomBytes, randomUUID } from "node:crypto";
import { OpenAccountDocument } from "@/components/auth/open-account.generated";
import { ViewerIdDocument } from "@/components/auth/viewer-id.generated";
import {
  CreateGameDocument,
  StartGameDocument,
} from "@/features/game-page/game-lifecycle.generated";
import { SaveGameScoreDocument } from "@/features/game-page/game-score.generated";
import { CreateDirectMessageDocument } from "@/features/chat/actions.generated";
import { AccountState } from "@/graphql/enums.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import { GRAPHQL_PATH } from "@/lib/graphql-config";
import { operationNameOf, type TypedDocument } from "@/lib/graphql/typed-document";
import type { Person } from "./people";
import {
  SetupAddTeamDocument,
  SetupCreateLeagueDocument,
  SetupCreateLeagueTeamDocument,
  SetupFollowDocument,
  SetupJoinAsCaptainDocument,
  SetupScheduleGameDocument,
  SetupShareInviteLinkDocument,
} from "./setup.generated";
import { askForToken } from "./token";

const { API_SERVER_URL, KEYCLOAK_REALM } = process.env;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ADULT_BIRTH_DATE = "1990-03-03";

interface Game {
  gameId: string;
  sides: readonly [{ id: string }, { id: string }];
}

type Worked<TResult> = Exclude<TResult[keyof TResult], { __typename: `${string}Error` }>;

async function send<TResult, TVariables>(
  { username, password }: Person,
  document: TypedDocument<TResult, TVariables>,
  variables: NoInfer<TVariables>,
): Promise<Worked<TResult>> {
  const operationName = operationNameOf(document);
  const token = await askForToken({
    realm: KEYCLOAK_REALM!,
    clientId: "e2e-setup",
    username,
    password,
  });
  const response = await fetch(`${API_SERVER_URL}${GRAPHQL_PATH}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: document, operationName, variables }),
  });
  if (!response.ok) throw new Error(`${operationName} failed: HTTP ${response.status}`);

  const { data, errors } = await response.json();
  if (errors) {
    throw new Error(`${operationName} failed: ${errors[0].extensions?.classification}`);
  }
  const [answer] = Object.values<Worked<TResult> & { __typename?: string }>(data);
  if (answer.__typename && !answer.__typename.endsWith("Response")) {
    throw new Error(`${operationName} failed: ${answer.__typename}`);
  }
  return answer;
}

async function idOf(person: Person) {
  const { id } = await send(person, ViewerIdDocument, {});
  return id;
}

export function as(person: Person) {
  async function addTeam(gameId: string) {
    const name = `Team ${randomBytes(4).toString("hex")}`;
    const { side } = await send(person, SetupAddTeamDocument, {
      input: { requestId: randomUUID(), gameId, name },
    });
    return { id: side.id, name };
  }

  async function addLeagueTeam(seasonId: string, name: string, captain: Person) {
    const { team } = await send(person, SetupCreateLeagueTeamDocument, {
      input: { requestId: randomUUID(), seasonId, name },
    });
    const { token } = await send(person, SetupShareInviteLinkDocument, { in: { teamId: team.id } });
    await send(captain, SetupJoinAsCaptainDocument, { token });
    return team.id;
  }

  return {
    async makeLeagueGameToReport({ reds, blues }: { reds: Person; blues: Person }) {
      const { league } = await send(person, SetupCreateLeagueDocument, {
        input: {
          requestId: randomUUID(),
          name: `League ${randomBytes(4).toString("hex")}`,
          timezone: "UTC",
          firstSeasonName: "First Season",
          gameDefaults: { basketball: { format: "FIVE_ON_FIVE" } },
        },
      });
      const seasonId = league.currentSeason!.id;
      const homeTeamId = await addLeagueTeam(seasonId, "Reds", reds);
      const awayTeamId = await addLeagueTeam(seasonId, "Blues", blues);
      const { game } = await send(person, SetupScheduleGameDocument, {
        input: {
          seasonId,
          homeTeamId,
          awayTeamId,
          localStart: new Date(Date.now() - TWO_HOURS_MS).toISOString().slice(0, 16),
        },
      });
      return { leagueId: league.id, gameId: game.id };
    },

    async openAccount() {
      const { account } = await send(person, OpenAccountDocument, {
        input: { birthDate: ADULT_BIRTH_DATE },
      });
      if (account.state !== AccountState.ACTIVE) {
        throw new Error(`The account of ${person.username} is ${account.state}`);
      }
    },

    async follow(other: Person) {
      await send(person, SetupFollowDocument, { input: { userId: await idOf(other) } });
    },

    async openChatWith(other: Person) {
      const { chatRoom } = await send(person, CreateDirectMessageDocument, {
        input: { userId: await idOf(other) },
      });
      return chatRoom.id;
    },

    addTeam,

    async makeGame({
      isStarted = false,
      ...input
    }: Partial<CreateGameInput> & { isStarted?: boolean } = {}) {
      const { game } = await send(person, CreateGameDocument, {
        input: {
          requestId: randomUUID(),
          sport: { basketball: { format: "FIVE_ON_FIVE" } },
          localStart: new Date(Date.now() + ONE_DAY_MS).toISOString().slice(0, 16),
          timeZone: "UTC",
          ...input,
        },
      });
      const sides = [await addTeam(game.id), await addTeam(game.id)] as const;
      if (isStarted) await send(person, StartGameDocument, { input: { id: game.id } });
      return { gameId: game.id, sides };
    },

    async saveScore({ gameId, sides }: Game, pointsA: number, pointsB: number) {
      await send(person, SaveGameScoreDocument, {
        input: {
          gameId,
          sides: [
            { sideId: sides[0].id, score: { points: pointsA } },
            { sideId: sides[1].id, score: { points: pointsB } },
          ],
        },
      });
    },
  };
}
