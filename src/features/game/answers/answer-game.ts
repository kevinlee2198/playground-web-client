"use server";

import type { AnswerGameInput } from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import { AnswerGameDocument } from "./answer-game.generated";

export async function answerGame(owner: Owner, input: AnswerGameInput) {
  return change(owner, AnswerGameDocument, { input });
}
