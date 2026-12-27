import {
  type ChatRoomEdge,
  type ChatRoomsPage,
  readChatRooms,
} from "@/app/api/read/chat-rooms/read-chat-rooms";
import { createAnswerOrder } from "@/components/chat/answer-order";
import { type Dispatch, type SetStateAction, useEffect, useState } from "react";
import { useMoreOfLiveList, withNextPage } from "./use-more-of-live-list";

function byNewest({ node: a }: ChatRoomEdge, { node: b }: ChatRoomEdge) {
  return (
    Date.parse(b.lastMessageDate) - Date.parse(a.lastMessageDate) ||
    b.id.localeCompare(a.id, undefined, { numeric: true })
  );
}

function createRoomsWriters(setList: Dispatch<SetStateAction<ChatRoomsPage>>) {
  const whole = createAnswerOrder<ChatRoomsPage>();
  const pages = createAnswerOrder<ChatRoomsPage>();
  let readsOfTheWhole = 0;

  return {
    changeRooms(change: (rooms: ChatRoomEdge[]) => ChatRoomEdge[]) {
      const changeList = (list: ChatRoomsPage) => ({ ...list, edges: change(list.edges) });
      whole.recordChange(changeList);
      pages.recordChange(changeList);
      setList(changeList);
    },
    async readAgain() {
      readsOfTheWhole += 1;
      const { settle, end } = whole.start();
      const result = await readChatRooms({});
      const list = result.kind === "loaded" ? settle(result.data) : undefined;
      end();
      if (list) setList(list);
    },
    async readPage(after: string) {
      const readsBefore = readsOfTheWhole;
      const { settle, end } = pages.start();
      const result = await readChatRooms({ after });
      const page = result.kind === "loaded" ? settle(result.data) : undefined;
      end();
      if (page && readsOfTheWhole === readsBefore) {
        const addPage = (shown: ChatRoomsPage) => withNextPage(shown, after, page);
        whole.recordChange(addPage);
        setList(addPage);
      }
      return result;
    },
  };
}

export function useChatRooms(firstPage: ChatRoomsPage) {
  const [list, setList] = useState(firstPage);
  const [{ changeRooms, readAgain, readPage }] = useState(() => createRoomsWriters(setList));

  useEffect(() => {
    void readAgain();
  }, [readAgain]);

  const more = useMoreOfLiveList(list.pageInfo, readPage);

  return { rooms: list.edges.toSorted(byNewest), more, changeRooms, readAgain };
}
