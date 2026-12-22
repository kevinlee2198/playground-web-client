"use server";

import { authRequest } from "@/lib/graphql/request";
import { FollowRequestsDocument } from "./follow-requests.generated";

export async function loadFollowRequests(first: number, after?: string) {
  try {
    const response = await authRequest(FollowRequestsDocument, { first, after });
    return response.data?.followRequests ?? null;
  } catch (error) {
    console.error("Failed to load follow requests:", error);
    return null;
  }
}
