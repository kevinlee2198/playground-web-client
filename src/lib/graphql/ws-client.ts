"use client";

import type { TokenInfo } from "@/components/auth/actions";
import { createClient, CloseCode, type Client } from "graphql-ws";
import { GRAPHQL_PATH } from "@/lib/graphql-config";

let client: Client | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
let lastExpiresAt: number | null = null;
let disposed = false;

const BUFFER_MS = 30_000;

const connectedClients = new WeakSet<Client>();

export function isConnected(graphQLClient: Client): boolean {
  return connectedClients.has(graphQLClient);
}

function getWsUrl(): string {
  const httpUrl = process.env.NEXT_PUBLIC_API_SERVER_URL;
  if (!httpUrl) {
    throw new Error("NEXT_PUBLIC_API_SERVER_URL is not defined");
  }
  return `${httpUrl.replace(/^http/, "ws")}${GRAPHQL_PATH}`;
}

function clearExpiryTimer(): void {
  if (expiryTimer) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
}

export function getGraphQLWsClient(
  fetchToken: () => Promise<TokenInfo | null>,
): Client {
  if (client) return client;
  disposed = false;

  const created: Client = createClient({
    url: getWsUrl(),
    connectionParams: async () => {
      try {
        const tokenInfo = await fetchToken();
        lastExpiresAt = tokenInfo?.expiresAt ?? null;
        return tokenInfo ? { Authorization: `Bearer ${tokenInfo.token}` } : {};
      } catch (error) {
        console.error("[graphql-ws] Failed to fetch token:", error);
        created.terminate();
        return {};
      }
    },
    retryAttempts: Infinity,
    retryWait: async (retries) => {
      const delay = Math.min(1000 * Math.pow(2, retries), 30000);
      await new Promise((resolve) => setTimeout(resolve, delay));
    },
    shouldRetry: () => !disposed,
    on: {
      error: (error) => {
        console.error("[graphql-ws] Connection error:", error);
      },
      connected: (socket) => {
        console.debug("[graphql-ws] Connected");
        connectedClients.add(created);
        clearExpiryTimer();
        const ws = socket as WebSocket;
        if (lastExpiresAt !== null) {
          const timeUntilClose = lastExpiresAt - Date.now() - BUFFER_MS;
          if (timeUntilClose > 0) {
            expiryTimer = setTimeout(() => {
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
        clearExpiryTimer();
      },
    },
  });

  client = created;
  return created;
}

export function disposeGraphQLWsClient(): void {
  disposed = true;
  clearExpiryTimer();
  if (client) {
    client.dispose();
    client = null;
  }
}
