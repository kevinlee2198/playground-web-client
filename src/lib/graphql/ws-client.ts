"use client";

import { createClient, CloseCode, type Client } from "graphql-ws";
import { GRAPHQL_PATH } from "@/lib/graphql-config";
import { retryWait, SILENCE_LIMIT_MS } from "./live-timing";
import { readLiveToken } from "./live-token";

let client: Client | null = null;
let clientPerson: string | null = null;

const BUFFER_MS = 30_000;

const connectedClients = new WeakSet<Client>();
const clientsNeedingSignIn = new WeakSet<Client>();

export function isConnected(graphQLClient: Client): boolean {
  return connectedClients.has(graphQLClient);
}

export function needsSignIn(graphQLClient: Client): boolean {
  return clientsNeedingSignIn.has(graphQLClient);
}

function getWsUrl(): string {
  const httpUrl = process.env.NEXT_PUBLIC_API_SERVER_URL;
  if (!httpUrl) {
    throw new Error("NEXT_PUBLIC_API_SERVER_URL is not defined");
  }
  return `${httpUrl.replace(/^http/, "ws")}${GRAPHQL_PATH}`;
}

export function getGraphQLWsClient(person: string | null): Client {
  if (client && clientPerson === person) return client;
  let lastExpiresAt: number | null = null;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let openedSocket: WebSocket;

  function restartSilenceTimer() {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => created.terminate(), SILENCE_LIMIT_MS);
  }

  const created: Client = createClient({
    url: getWsUrl(),
    connectionParams: async () => {
      const socket = openedSocket;
      const isOpen = () => socket.readyState === WebSocket.OPEN;
      try {
        const live = await readLiveToken();
        if (!isOpen()) return {};
        const ownToken = live?.subject === person ? live : null;
        lastExpiresAt = ownToken?.expiresAt ?? null;
        if (person !== null && !ownToken) clientsNeedingSignIn.add(created);
        else clientsNeedingSignIn.delete(created);
        return ownToken ? { Authorization: `Bearer ${ownToken.token}` } : {};
      } catch (error) {
        console.error("[graphql-ws] Failed to fetch token:", error);
        if (isOpen()) created.terminate();
        return {};
      }
    },
    retryAttempts: Infinity,
    retryWait: (retries) => new Promise((resolve) => setTimeout(resolve, retryWait(retries))),
    shouldRetry: () => true,
    on: {
      error: (error) => {
        console.error("[graphql-ws] Connection error:", error);
      },
      opened: (socket) => {
        openedSocket = socket as WebSocket;
        restartSilenceTimer();
      },
      message: restartSilenceTimer,
      connected: (socket) => {
        console.debug("[graphql-ws] Connected");
        connectedClients.add(created);
        const ws = socket as WebSocket;
        if (lastExpiresAt !== null) {
          const timeUntilClose = lastExpiresAt - Date.now() - BUFFER_MS;
          if (timeUntilClose > 0) {
            setTimeout(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.close(CloseCode.Forbidden, "Forbidden");
              }
            }, timeUntilClose);
          }
        }
      },
      closed: (event) => {
        console.debug("[graphql-ws] Closed:", event);
        connectedClients.delete(created);
        clearTimeout(silenceTimer);
      },
    },
  });

  client = created;
  clientPerson = person;
  return created;
}

export function disposeGraphQLWsClient(): void {
  if (client) {
    client.dispose();
    client = null;
  }
}
