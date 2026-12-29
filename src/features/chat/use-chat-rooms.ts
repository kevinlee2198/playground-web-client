import {
  type ChatRoomEdge,
  type ChatRoomsPage,
  readChatRooms,
} from "@/features/chat/reads/read-chat-rooms";
import { createAnswerOrder } from "@/features/chat/answer-order";
import { failureOf } from "@/lib/read-from";
import { type Dispatch, type SetStateAction, useState } from "react";
import { useMoreOfLiveList } from "@/hooks/use-more-of-live-list";
import { withNextPage } from "@/hooks/use-next-pages";

export interface ListRead {
  isReading: boolean;
  failure: "signIn" | "failed" | null;
}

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
    async readWhole() {
      const thisRead = ++readsOfTheWhole;
      const { settle, end } = whole.start();
      const result = await readChatRooms({});
      const list = result.kind === "loaded" ? settle(result.data) : undefined;
      end();
      if (list) setList(list);
      return { result, isNewest: thisRead === readsOfTheWhole };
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
  const [listRead, setListRead] = useState<ListRead>({ isReading: false, failure: null });
  const [{ changeRooms, readWhole, readPage }] = useState(() => createRoomsWriters(setList));

  async function readAgain() {
    setListRead((last) => ({ ...last, isReading: true }));
    const { result, isNewest } = await readWhole();
    if (isNewest) setListRead({ isReading: false, failure: failureOf(result) });
  }

  const more = useMoreOfLiveList(list.pageInfo, readPage);

  return { rooms: list.edges.toSorted(byNewest), more, listRead, changeRooms, readAgain };
}
