import { randomBytes, randomUUID } from "node:crypto";
import { ChatViewerDocument } from "@/app/[locale]/chat/chat-viewer.generated";
import {
  CreateGameDocument,
  StartGameDocument,
} from "@/app/[locale]/game/game-lifecycle.generated";
import { SaveGameScoreDocument } from "@/app/[locale]/game/game-score.generated";
import { CurrentUserDocument } from "@/app/api/read/current-user/current-user.generated";
import { CreateDirectMessageDocument } from "@/components/chat/actions.generated";
import type { CreateGameInput } from "@/graphql/inputs.generated";
import { GRAPHQL_PATH } from "@/lib/graphql-config";
import { operationNameOf, type TypedDocument } from "@/lib/graphql/typed-document";
import type { Person } from "./people";
import { SetupAddTeamDocument, SetupFollowDocument } from "./setup.generated";
import { askForToken } from "./token";

const { API_SERVER_URL, KEYCLOAK_REALM } = process.env;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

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
  const { id } = await send(person, ChatViewerDocument, {});
  return id;
}

export function as(person: Person) {
  async function addTeam(gameId: string) {
    const name = `Team ${randomBytes(4).toString("hex")}`;
    const { participant } = await send(person, SetupAddTeamDocument, {
      input: { requestId: randomUUID(), gameId, name },
    });
    return { id: participant.id, name };
  }

  return {
    async openAccount() {
      await send(person, CurrentUserDocument, {});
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
            { participantId: sides[0].id, score: { points: pointsA } },
            { participantId: sides[1].id, score: { points: pointsB } },
          ],
        },
      });
    },
  };
}
