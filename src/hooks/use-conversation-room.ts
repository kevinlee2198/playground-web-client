import type { ChatRoom } from "@/app/api/read/chat-room/read-chat-room";
import { createAnswerOrder } from "@/components/chat/answer-order";
import type { MembersChange } from "@/components/chat/chat-members";
import type { ReadResult } from "@/lib/graphql/read-for";
import { type Dispatch, type SetStateAction, useState } from "react";

type Room = ChatRoom | null | undefined;

function createRoomWriters(setRoom: Dispatch<SetStateAction<Room>>) {
  const order = createAnswerOrder<Room>();

  function changeRoom(change: (room: ChatRoom) => ChatRoom) {
    const changeShown = (room: Room) => room && change(room);
    order.recordChange(changeShown);
    setRoom(changeShown);
  }

  return {
    changeMembers(change: MembersChange) {
      changeRoom((room) => ({
        ...room,
        members: { ...room.members, edges: change(room.members.edges) },
      }));
    },
    closeSending() {
      changeRoom((room) => ({ ...room, viewerCan: { ...room.viewerCan, sendMessage: false } }));
    },
    startRoomRead() {
      const { settle, end } = order.start();
      return {
        end,
        show(result: ReadResult<ChatRoom>) {
          if (result.kind !== "loaded" && result.kind !== "notFound") return;
          const room = settle(result.kind === "loaded" ? result.data : null);
          if (room !== undefined) setRoom(room);
        },
      };
    },
  };
}

export function useConversationRoom() {
  const [room, setRoom] = useState<Room>(undefined);
  const [writers] = useState(() => createRoomWriters(setRoom));
  return { room, ...writers };
}
