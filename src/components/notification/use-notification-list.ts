import type { NotificationsQueryVariables } from "@/app/api/read/notifications/notifications.generated";
import { readNotifications } from "@/app/api/read/notifications/read-notifications";
import { outcomeOf } from "@/hooks/use-change";
import { useIsPageVisible } from "@/hooks/use-is-page-visible";
import type { ForwardPageInfo } from "@/lib/graphql-connection";
import type { Owner } from "@/lib/graphql/change";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { markNotificationsRead } from "./actions";
import type { NotificationEntryFragment } from "./notification-item.generated";

const PAGE_SIZE = 10;

interface OpenList {
  arrived: NotificationEntryFragment[];
  loaded: NotificationEntryFragment[];
  newIds: ReadonlySet<string>;
  pageInfo: ForwardPageInfo | null;
  loading: "list" | "more" | null;
  failed: "list" | "more" | null;
}

const LOADING_LIST: OpenList = {
  arrived: [],
  loaded: [],
  newIds: new Set(),
  pageInfo: null,
  loading: "list",
  failed: null,
};

function entriesOf({ arrived, loaded }: OpenList): NotificationEntryFragment[] {
  const loadedIds = new Set(loaded.map(({ id }) => id));
  return [...arrived.filter(({ id }) => !loadedIds.has(id)), ...loaded];
}

function withUnread(newIds: ReadonlySet<string>, answered: NotificationEntryFragment[]) {
  return new Set([...newIds, ...answered.filter(({ isRead }) => !isRead).map(({ id }) => id)]);
}

function useMarkRead(owner: Owner) {
  const isSendingRef = useRef(false);
  const waitingRef = useRef<string | null>(null);

  return async function markRead(upTo: string) {
    waitingRef.current = upTo;
    if (isSendingRef.current) return;

    isSendingRef.current = true;
    while (waitingRef.current !== null) {
      const next = waitingRef.current;
      waitingRef.current = null;
      await outcomeOf(() => markNotificationsRead(owner, next));
    }
    isSendingRef.current = false;
  };
}

export function useNotificationList(owner: Owner, unreadCount: number) {
  const [isOpen, setIsOpen] = useState(false);
  const [list, setList] = useState(LOADING_LIST);
  const newestRequestRef = useRef({});
  const isPageVisible = useIsPageVisible();
  const markRead = useMarkRead(owner);

  const { newIds, pageInfo, loading, failed } = list;
  const entries = pageInfo ? entriesOf(list) : [];

  const upTo = isOpen && isPageVisible ? entries[0]?.createdDate : undefined;
  const markShown = useEffectEvent((upTo: string) => {
    if (unreadCount !== 0 || newIds.size > 0) void markRead(upTo);
  });
  useEffect(() => {
    if (upTo) markShown(upTo);
  }, [upTo, pageInfo]);

  async function load(part: "list" | "more", variables: NotificationsQueryVariables) {
    const request = {};
    newestRequestRef.current = request;

    const result = await readNotifications(variables);
    if (newestRequestRef.current !== request) return;
    if (result.kind !== "loaded") {
      setList((prev) => ({ ...prev, loading: null, failed: prev.failed ?? part }));
      return;
    }
    const { edges, pageInfo } = result.data;
    const answered = edges.map(({ node }) => node);
    setList((prev) => ({
      arrived: prev.arrived,
      loaded: part === "more" ? [...prev.loaded, ...answered] : answered,
      newIds: withUnread(prev.newIds, answered),
      pageInfo,
      loading: null,
      failed: null,
    }));
  }

  function open() {
    setIsOpen(true);
    setList(LOADING_LIST);
    void load("list", { first: PAGE_SIZE });
  }

  function readAgain() {
    setList((prev) => ({ ...prev, arrived: [], loaded: entriesOf(prev), loading: "list" }));
    void load("list", { first: Math.max(PAGE_SIZE, entries.length) });
  }

  function loadMore() {
    const after = pageInfo?.endCursor;
    if (!after) return;
    setList((prev) => ({ ...prev, loading: "more" }));
    void load("more", { first: PAGE_SIZE, after });
  }

  function add(notification: NotificationEntryFragment) {
    setList((prev) => ({
      ...prev,
      arrived: [notification, ...prev.arrived],
      newIds: withUnread(prev.newIds, [notification]),
    }));
  }

  return {
    isOpen,
    open,
    close: () => setIsOpen(false),
    entries,
    newIds,
    hasNextPage: pageInfo?.hasNextPage ?? false,
    loading,
    failed,
    readAgain,
    loadMore,
    add,
  };
}
