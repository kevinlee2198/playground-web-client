"use client";

import { usePageSubject } from "@/components/auth/page-person";
import type { GameDetailFragment } from "@/components/game/live/game-detail-client.generated";
import { rosterUserIds } from "@/components/game/score/participant-utils";
import { toast } from "@/components/ui/toast";
import { GameStatus } from "@/graphql/enums.generated";
import { outcomeOf } from "@/hooks/use-change";
import type { StatCategoryKey } from "@/lib/stats/categories";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { type Entering, type Entries, NOTHING_ENTERED, onlyOf } from "./entering";
import { canEditRow } from "./rows";
import { saveStats } from "./save-stats";
import { createStatEntry, type SaveAnswer, type StatEntry } from "./stat-entry";
import type { StatsStore } from "./stats-store";

const ANSWER_LIMIT_MS = 40_000;

const StatEntryContext = createContext<StatEntry | null>(null);

export const StatEntryProvider = StatEntryContext.Provider;

function failedAfter(ms: number): Promise<{ kind: "failed" }> {
  return new Promise((resolve) => {
    setTimeout(() => resolve({ kind: "failed" }), ms);
  });
}

export function useNewStatEntry(
  stats: StatsStore,
  game: GameDetailFragment,
  currentUserId: string | null,
): StatEntry {
  const t = useTranslations();
  const owner = usePageSubject();

  const [{ statEntry, setOnPage }] = useState(() => {
    let isOnPage = false;
    const toldToSignIn = new Set<string>();

    async function send<K extends StatCategoryKey>(
      category: K,
      requestId: string,
      entries: Entries,
    ): Promise<SaveAnswer<K>> {
      const outcome = await Promise.race([
        outcomeOf(() => saveStats(category, owner, game.id, requestId, entries)),
        failedAfter(ANSWER_LIMIT_MS),
      ]);
      switch (outcome.kind) {
        case "worked":
          return { kind: "saved", rows: outcome.data.stats };
        case "refused":
          toast.add({ title: t("common.outcomes.refused"), type: "error" });
          return { kind: "refused" };
        case "signIn":
          if (!toldToSignIn.has(requestId)) {
            toldToSignIn.add(requestId);
            toast.add({ title: t("common.outcomes.signIn"), type: "error" });
          }
          return { kind: "noAnswer" };
        case "failed":
          if (!isOnPage) toast.add({ title: t("common.outcomes.failed"), type: "error" });
          return { kind: "noAnswer" };
        case "differentPerson":
          return { kind: "noAnswer" };
      }
    }

    return {
      statEntry: createStatEntry(stats, send),
      setOnPage: (next: boolean) => {
        isOnPage = next;
      },
    };
  });

  useEffect(() => {
    setOnPage(true);
    return () => setOnPage(false);
  }, [setOnPage]);

  const { participants, canEnterStats: enterStats, canEnterOwnStats: enterOwnStats } = game;
  const isFinalized = game.gameStatus === GameStatus.FINALIZED;
  useEffect(() => {
    const roster = rosterUserIds(participants);
    const viewer = { userId: currentUserId, enterStats, enterOwnStats };
    const lost = statEntry.keepOnly(
      new Set([...roster].filter((userId) => canEditRow(viewer, userId))),
    );
    if (![...lost].some((userId) => roster.has(userId))) return;
    toast.add({
      title: t(isFinalized ? "game.live.resultsFinalizedWhileEditing" : "common.outcomes.refused"),
      type: "error",
    });
  }, [statEntry, participants, currentUserId, enterStats, enterOwnStats, isFinalized, t]);

  return statEntry;
}

export function useStatEntry(): StatEntry {
  const statEntry = useContext(StatEntryContext);
  if (!statEntry) throw new Error("There is no StatEntryProvider around this component");
  return statEntry;
}

function enteringOf({ unsaved, request }: Entering, userId: string): Entering {
  if (!unsaved[userId] && !request?.entries[userId]) return NOTHING_ENTERED;
  const own = new Set([userId]);
  return {
    unsaved: onlyOf(unsaved, own),
    request: request && { ...request, entries: onlyOf(request.entries, own) },
  };
}

export function useRowEntering(category: StatCategoryKey, userId: string): Entering {
  const statEntry = useStatEntry();
  const subscribe = useCallback(
    (listener: () => void) => statEntry.subscribe(category, listener),
    [statEntry, category],
  );
  const read = () => JSON.stringify(enteringOf(statEntry.get(category), userId));
  const entering = useSyncExternalStore(subscribe, read, read);
  return useMemo(() => JSON.parse(entering) as Entering, [entering]);
}
