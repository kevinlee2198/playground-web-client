"use client";

import { usePageSubject } from "@/components/auth/page-person";
import type { GameDetailFragment } from "@/features/game/game-detail.generated";
import { ownAthlete } from "@/features/game/own-athlete";
import { hasSettledLeagueResult } from "@/features/game/score/result-words";
import { toast } from "@/components/ui/toast";
import { outcomeOf } from "@/hooks/use-change";
import type { StatCategoryKey } from "@/features/stats/categories";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  type CellProblem,
  type CellState,
  cellState,
  type Entering,
  type Entries,
  NOTHING_ENTERED,
  onlyOf,
} from "./entering";
import { canEditRow, type GridPlayer } from "./rows";
import { saveStats } from "./save-stats";
import { createStatEntry, type SaveAnswer, type StatEntry } from "./stat-entry";
import type { StatsStore } from "./stats-store";
import { useDerivedFrom, useStatsStore } from "./use-stats-store";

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

  const { sides, canEnterStats: enterStats, canEnterOwnStats: enterOwnStats } = game;
  const isSettled = hasSettledLeagueResult(game);
  useEffect(() => {
    const roster = new Set(sides.flatMap(({ athletes }) => athletes.map(({ id }) => id)));
    const athleteId = ownAthlete(sides, currentUserId)?.id ?? null;
    const viewer = { athleteId, enterStats, enterOwnStats };
    const lost = statEntry.keepOnly(
      new Set([...roster].filter((id) => canEditRow(viewer, id))),
    );
    if (![...lost].some((id) => roster.has(id))) return;
    toast.add({
      title: t(isSettled ? "game.live.resultsFinalizedWhileEditing" : "common.outcomes.refused"),
      type: "error",
    });
  }, [statEntry, sides, currentUserId, enterStats, enterOwnStats, isSettled, t]);

  return statEntry;
}

export function useStatEntry(): StatEntry {
  const statEntry = useContext(StatEntryContext);
  if (!statEntry) throw new Error("There is no StatEntryProvider around this component");
  return statEntry;
}

function enteringOf({ unsaved, request }: Entering, athleteId: string): Entering {
  if (!unsaved[athleteId] && !request?.entries[athleteId]) return NOTHING_ENTERED;
  const own = new Set([athleteId]);
  return {
    unsaved: onlyOf(unsaved, own),
    request: request && { ...request, entries: onlyOf(request.entries, own) },
  };
}

export function useRowEntering(category: StatCategoryKey, athleteId: string): Entering {
  const statEntry = useStatEntry();
  const subscribe = useCallback(
    (listener: () => void) => statEntry.subscribe(category, listener),
    [statEntry, category],
  );
  return useDerivedFrom(subscribe, () => enteringOf(statEntry.get(category), athleteId));
}

interface GridEntering {
  state: CellState;
  canRetry: boolean;
  problems: { athleteId: string; field: string; problem: CellProblem }[];
}

function gridEnteringOf(
  statEntry: StatEntry,
  category: StatCategoryKey,
  players: readonly GridPlayer[],
): GridEntering {
  const entering = statEntry.get(category);
  const { unsaved, request } = entering;
  const cells = players.flatMap(({ id: athleteId }) => {
    const problems = statEntry.problems(category, athleteId);
    const requested = request?.entries[athleteId] ?? {};
    return Object.keys({ ...requested, ...unsaved[athleteId] }).map((field) => ({
      athleteId,
      field,
      problem: problems[field],
      isRequested: field in requested,
      state: cellState(entering, athleteId, field, problems[field]),
    }));
  });
  const states = new Set(cells.map(({ state }) => state));
  const isWaiting = request !== null && request.state !== "sending";
  return {
    state: (["notSaved", "saving"] as const).find((state) => states.has(state)) ?? "saved",
    canRetry: isWaiting && cells.some(({ isRequested, problem }) => isRequested || !problem),
    problems: cells.flatMap(({ athleteId, field, problem }) =>
      problem ? [{ athleteId, field, problem }] : [],
    ),
  };
}

export function useGridEntering(
  category: StatCategoryKey,
  players: readonly GridPlayer[],
): GridEntering {
  const statEntry = useStatEntry();
  const stats = useStatsStore();
  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = [
        statEntry.subscribe(category, listener),
        stats.subscribeCategory(category, listener),
      ];
      return () => stops.forEach((stop) => stop());
    },
    [statEntry, stats, category],
  );
  return useDerivedFrom(subscribe, () => gridEnteringOf(statEntry, category, players));
}
