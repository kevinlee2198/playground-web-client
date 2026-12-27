import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { readChatRoomMembers } from "@/app/api/read/chat-room-members/read-chat-room-members";
import { createAnswerOrder } from "@/components/chat/answer-order";
import { addMembers, type MembersChange, type OpenChatRoom } from "@/components/chat/chat-members";
import type { ReadResult } from "@/lib/graphql/read-for";
import { type Dispatch, type SetStateAction, useState } from "react";

type Room = OpenChatRoom | null | undefined;
type Members = OpenChatRoom["members"];

function withMembersPage(shown: Members, after: string, { edges, pageInfo }: Members): Members {
  if (shown.pageInfo.endCursor !== after) return shown;
  return { edges: addMembers(edges.map(({ node }) => node))(shown.edges), pageInfo };
}

function createRoomWriters(setRoom: Dispatch<SetStateAction<Room>>) {
  const order = createAnswerOrder<Room>();
  const pages = createAnswerOrder<Members>();

  function changeRoom(change: (room: OpenChatRoom) => OpenChatRoom) {
    const changeShown = (room: Room) => room && change(room);
    order.recordChange(changeShown);
    setRoom(changeShown);
  }

  return {
    changeMembers(change: MembersChange) {
      const changePage = (members: Members) => ({ ...members, edges: change(members.edges) });
      pages.recordChange(changePage);
      changeRoom((room) => ({ ...room, members: changePage(room.members) }));
    },
    async readMoreMembers(chatRoomId: string, after: string) {
      const { settle, end } = pages.start();
      const result = await readChatRoomMembers({ chatRoomId, after });
      const page = result.kind === "loaded" ? settle(result.data) : undefined;
      end();
      if (page) {
        changeRoom((room) => ({ ...room, members: withMembersPage(room.members, after, page) }));
      }
      return result;
    },
    closeSending() {
      changeRoom((room) => ({ ...room, canSendMessage: false }));
    },
    startRoomRead() {
      const { settle, end } = order.start();
      return {
        end,
        show(result: ReadResult<ChatRoom>) {
          if (result.kind !== "loaded" && result.kind !== "notFound") return undefined;
          const room = settle(result.kind === "loaded" ? result.data : null);
          if (room !== undefined) setRoom(room);
          return room;
        },
      };
    },
    reopen() {
      setRoom(undefined);
    },
  };
}

export function useConversationRoom() {
  const [room, setRoom] = useState<Room>(undefined);
  const [writers] = useState(() => createRoomWriters(setRoom));
  return { room, ...writers };
}
