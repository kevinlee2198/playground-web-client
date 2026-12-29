"use server";

import { change, type Owner } from "@/lib/graphql/change";
import { refresh } from "next/cache";
import {
  AddGameMediaLinkDocument,
  DeleteGameMediaDocument,
  ResolveUrlDocument,
} from "./media-actions.generated";

export async function resolveUrl(owner: Owner, url: string, gameId: string) {
  return change(owner, ResolveUrlDocument, { input: { url, gameId } });
}

export async function addGameMediaLink(owner: Owner, url: string, gameId: string) {
  const outcome = await change(owner, AddGameMediaLinkDocument, { input: { url, gameId } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}

export async function deleteGameMedia(owner: Owner, id: string) {
  const outcome = await change(owner, DeleteGameMediaDocument, { input: { id } });
  if (outcome.kind === "worked") refresh();
  return outcome;
}
