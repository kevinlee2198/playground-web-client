import {
  type ChatRoomEdge,
  type ChatRoomsPage,
  readChatRooms,
} from "@/app/api/read/chat-rooms/read-chat-rooms";
import { createAnswerOrder } from "@/components/chat/answer-order";
import { type Dispatch, type SetStateAction, useEffect, useState } from "react";
import { useMoreOfLiveList, withNextPage } from "./use-more-of-live-list";

function byNewest(a: ChatRoomEdge, b: ChatRoomEdge) {
  return Date.parse(b.node.lastModifiedDate) - Date.parse(a.node.lastModifiedDate);
}

function createRoomsWriters(setList: Dispatch<SetStateAction<ChatRoomsPage>>) {
  const whole = createAnswerOrder<ChatRoomsPage>();
  const pages = createAnswerOrder<ChatRoomsPage>();
  let timesReplaced = 0;

  return {
    changeRooms(change: (rooms: ChatRoomEdge[]) => ChatRoomEdge[]) {
      const changeList = (list: ChatRoomsPage) => ({ ...list, edges: change(list.edges) });
      whole.recordChange(changeList);
      pages.recordChange(changeList);
      setList(changeList);
    },
    async readAgain() {
      const { settle, end } = whole.start();
      const result = await readChatRooms({});
      const list = result.kind === "loaded" ? settle(result.data) : undefined;
      end();
      if (!list) return;
      timesReplaced += 1;
      setList(list);
    },
    async readPage(after: string) {
      const replacedBefore = timesReplaced;
      const { settle, end } = pages.start();
      const result = await readChatRooms({ after });
      const page = result.kind === "loaded" ? settle(result.data) : undefined;
      end();
      if (page && timesReplaced === replacedBefore) {
        setList((shown) => withNextPage(shown, after, page));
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
