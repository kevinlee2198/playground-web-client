import { createAnswerOrder } from "@/components/chat/answer-order";
import type { MembersChange } from "@/components/chat/chat-members";
import type { ChatRoomDetailNode } from "@/lib/types/chat";
import { type Dispatch, type SetStateAction, useState } from "react";

type Room = ChatRoomDetailNode | null;

function createRoomWriters(setRoom: Dispatch<SetStateAction<Room>>) {
  const order = createAnswerOrder<Room>();

  function changeRoom(change: (room: Room) => Room) {
    order.recordChange(change);
    setRoom(change);
  }

  return {
    changeMembers(change: MembersChange) {
      changeRoom(
        (room) =>
          room && { ...room, members: { ...room.members, edges: change(room.members.edges) } },
      );
    },
    closeSending() {
      changeRoom(
        (room) => room && { ...room, viewerCan: { ...room.viewerCan, sendMessage: false } },
      );
    },
    startRoomRead() {
      const { isOutdated, settle, end } = order.start();
      return {
        isOutdated,
        end,
        show(answer: ChatRoomDetailNode): boolean {
          const room = settle(answer);
          if (!room) return false;
          setRoom(room);
          return true;
        },
      };
    },
  };
}

export function useConversationRoom() {
  const [room, setRoom] = useState<Room>(null);
  const [writers] = useState(() => createRoomWriters(setRoom));
  return { room, ...writers };
}
