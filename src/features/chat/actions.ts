"use server";

import type {
  CreateGroupChatInput,
  ReadChatRoomInput,
  SendChatMessageInput,
  UpdateChatRoomMemberRoleInput,
} from "@/graphql/inputs.generated";
import { change, type Owner } from "@/lib/graphql/change";
import {
  AddChatRoomMembersDocument,
  CreateDirectMessageDocument,
  CreateGroupChatDocument,
  DeleteChatMessageDocument,
  LeaveChatRoomDocument,
  ReadChatRoomDocument,
  RemoveChatRoomMemberDocument,
  SendChatMessageDocument,
  UpdateChatMessageDocument,
  UpdateChatRoomMemberRoleDocument,
} from "./actions.generated";

export async function createDirectMessage(owner: Owner, userId: string) {
  return change(owner, CreateDirectMessageDocument, { input: { userId } });
}

export async function createGroupChat(owner: Owner, input: CreateGroupChatInput) {
  return change(owner, CreateGroupChatDocument, { input });
}

export async function sendMessage(owner: Owner, input: SendChatMessageInput) {
  return change(owner, SendChatMessageDocument, { input });
}

export async function editMessage(owner: Owner, id: string, content: string) {
  return change(owner, UpdateChatMessageDocument, { input: { textMessage: { id, content } } });
}

export async function deleteMessage(owner: Owner, id: string) {
  return change(owner, DeleteChatMessageDocument, { input: { id } });
}

export async function addChatMembers(owner: Owner, chatRoomId: string, userIds: string[]) {
  return change(owner, AddChatRoomMembersDocument, { input: { chatRoomId, userIds } });
}

export async function removeMember(owner: Owner, chatRoomId: string, userId: string) {
  return change(owner, RemoveChatRoomMemberDocument, { input: { chatRoomId, userId } });
}

export async function changeMemberRole(owner: Owner, input: UpdateChatRoomMemberRoleInput) {
  return change(owner, UpdateChatRoomMemberRoleDocument, { input });
}

export async function leaveChat(owner: Owner, chatRoomId: string) {
  return change(owner, LeaveChatRoomDocument, { input: { chatRoomId } });
}

export async function markChatRoomRead(owner: Owner, input: ReadChatRoomInput) {
  return change(owner, ReadChatRoomDocument, { input });
}
